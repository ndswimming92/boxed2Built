import { useState, useEffect, useMemo, useRef } from 'react';
import { X, Plus, Trash2, Save, Send, AlertCircle, CheckCircle, Download, Gift } from 'lucide-react';
import { Invoice, supabase } from '../../lib/supabase';
import {
  createInvoice,
  updateInvoice,
  addLineItem,
  updateLineItem,
  deleteLineItem,
  getInvoice,
  sendInvoiceEmail,
  calculatePaymentTermsDueDate,
  invoiceTypeHasDueDate,
  getInvoiceSettings,
  BOX_REMOVAL_LINE_ITEM,
} from '../../services/invoiceService';
import { downloadInvoicePDF } from '../../utils/invoicePDFGenerator';
import { invoiceLabels } from '../../utils/invoiceLabels';
import { getAppliedCoupon } from '../../services/inquiryService';
import { couponLineDescription, discountAmount } from '../../utils/coupon';
import { BusinessService } from '../../services/businessService';
import type { Client } from '../../services/clientService';
import ClientPicker, { type PickedClient } from './ClientPicker';

interface InvoiceFormModalProps {
  businessId: string;
  invoice?: Invoice | null;
  inquiryId?: string;
  jobId?: string;
  /** What a new invoice starts as. Ignored when editing: the saved type wins. */
  initialType?: 'estimate' | 'deposit' | 'progress' | 'final' | 'general';
  initialData?: {
    client_name?: string;
    client_email?: string;
    client_phone?: string;
    client_address?: string;
  };
  onClose: () => void;
  onSaved: () => void;
}

interface LineItemForm {
  id?: string;
  item_type: 'labor' | 'material' | 'other' | 'discount';
  description: string;
  quantity: number;
  unit_price: number;
  is_taxable: boolean;
  /** Marks the line this modal added for a coupon. Never persisted. */
  source?: 'coupon';
}

const PAYMENT_TERMS_OPTIONS = [
  { value: 'Due Upon Completion', label: 'Due Upon Completion' },
  { value: 'Due on Receipt', label: 'Due on Receipt' },
  { value: 'Net 15', label: 'Net 15 (15 days)' },
  { value: 'Net 30', label: 'Net 30 (30 days)' },
  { value: 'Net 45', label: 'Net 45 (45 days)' },
  { value: 'Net 60', label: 'Net 60 (60 days)' },
];

// Derived so the dropdown can never disagree with what the customer is sent.
const INVOICE_TYPES = (['general', 'estimate', 'deposit', 'progress', 'final'] as const).map(
  (value) => ({ value, label: invoiceLabels(value).type }),
);


function formatPhoneNumber(value: string): string {
  const cleaned = value.replace(/\D/g, '');

  if (cleaned.length === 0) {
    return '';
  }

  if (cleaned.length <= 3) {
    return cleaned;
  }

  if (cleaned.length <= 6) {
    return `${cleaned.slice(0, 3)}-${cleaned.slice(3)}`;
  }

  return `${cleaned.slice(0, 3)}-${cleaned.slice(3, 6)}-${cleaned.slice(6, 10)}`;
}

function validatePhoneNumber(phone: string): boolean {
  const cleaned = phone.replace(/\D/g, '');

  if (cleaned.length !== 10) {
    return false;
  }

  const areaCode = parseInt(cleaned.substring(0, 3));
  const prefix = parseInt(cleaned.substring(3, 6));

  if (areaCode < 200 || areaCode > 999) {
    return false;
  }

  if (prefix < 200 || prefix > 999) {
    return false;
  }

  return true;
}

const dueDateBasisFor = (type: string, date: string, terms: string) => [type, date, terms].join('|');

export default function InvoiceFormModal({
  businessId,
  invoice,
  inquiryId,
  jobId,
  initialType,
  initialData,
  onClose,
  onSaved,
}: InvoiceFormModalProps) {
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  // Which button started the save, so only that one shows the spinner.
  const [saveAction, setSaveAction] = useState<'save' | 'send' | null>(null);
  // Synchronous guard: state updates are async, so a fast double-click could
  // otherwise start two saves (and send the email twice).
  const saveInFlight = useRef(false);
  const [downloading, setDownloading] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  // Tracks the invoice ID once created in this modal session, so a retry after
  // a failed "Save & Send" (e.g. cooldown) updates the same row instead of
  // inserting a duplicate invoice (the `invoice` prop never updates mid-session).
  const [savedInvoiceId, setSavedInvoiceId] = useState<string | null>(null);

  const [invoiceType, setInvoiceType] = useState<'estimate' | 'deposit' | 'progress' | 'final' | 'general'>(initialType ?? 'estimate');
  // Client profile picked from the saved-client list; null when the details are typed in.
  const [organizationId, setOrganizationId] = useState<string | null>(null);
  const [pickedClient, setPickedClient] = useState<PickedClient | null>(null);
  const [clientName, setClientName] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [phoneError, setPhoneError] = useState('');
  const [clientAddress, setClientAddress] = useState('');
  const [invoiceDate, setInvoiceDate] = useState(() => {
    const today = new Date();
    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const day = String(today.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  });
  const [paymentTerms, setPaymentTerms] = useState('Net 30');
  const [dueDate, setDueDate] = useState('');
  const [taxRate, setTaxRate] = useState(0);
  const [taxOverride, setTaxOverride] = useState(false);
  const [manualTaxAmount, setManualTaxAmount] = useState(0);
  const [notes, setNotes] = useState('');
  const [internalNotes, setInternalNotes] = useState('');
  const [lateFeesEnabled, setLateFeesEnabled] = useState(false);
  const [lateFeeType, setLateFeeType] = useState<'fixed' | 'percentage'>('fixed');
  const [lateFeeAmount, setLateFeeAmount] = useState(25);
  const [lateFeeGraceDays, setLateFeeGraceDays] = useState(5);

  // Box removal and cleanup goes on every new invoice. An existing invoice
  // replaces these with its saved lines when it loads.
  const [enteredLineItems, setLineItems] = useState<LineItemForm[]>([
    { ...BOX_REMOVAL_LINE_ITEM },
    { item_type: 'labor', description: '', quantity: 1, unit_price: 0, is_taxable: false },
  ]);
  // The coupon the customer was quoted with, if this invoice is being raised
  // against an inquiry (or the job that inquiry became).
  const [coupon, setCoupon] = useState<{
    code: string;
    discount_type: 'fixed' | 'percentage';
    discount_value: number;
  } | null>(null);

  // A percentage coupon has no fixed dollar value until there is something to
  // take it off, so its line tracks whatever the other lines currently total.
  const lineItems = useMemo(() => {
    if (!coupon || coupon.discount_type !== 'percentage') return enteredLineItems;

    const index = enteredLineItems.findIndex((item) => item.source === 'coupon');
    if (index === -1) return enteredLineItems;

    const base = enteredLineItems
      .filter((item) => item.item_type !== 'discount')
      .reduce((sum, item) => sum + item.quantity * item.unit_price, 0);

    const priced = [...enteredLineItems];
    priced[index] = { ...priced[index], unit_price: -discountAmount(coupon, base) };
    return priced;
  }, [enteredLineItems, coupon]);

  useEffect(() => {
    supabase
      .from('business_info')
      .select('organization_id')
      .eq('id', businessId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (error) console.error('Error fetching business organization:', error);
        setOrganizationId(data?.organization_id ?? null);
      });
  }, [businessId]);

  // Picking a saved client fills in their details, which stay editable. Email is what
  // links the invoice to the client profile when it is saved.
  const handleClientSelected = (client: Client) => {
    setPickedClient({
      id: client.id,
      name: client.name,
      email: client.email,
      phone: client.phone,
      address: client.address,
    });
    setClientName(client.name || '');
    setClientEmail(client.email || '');
    setClientPhone(client.phone ? formatPhoneNumber(client.phone) : '');
    setClientAddress(client.address || '');
    setPhoneError('');
  };

  const handleClientCleared = () => {
    setPickedClient(null);
    setClientName('');
    setClientEmail('');
    setClientPhone('');
    setClientAddress('');
    setPhoneError('');
  };

  // The due date follows the type, date and terms, and stays editable. Loading a
  // saved invoice marks its own date as worked out already, so one changed by
  // hand is kept.
  const dueDateBasis = dueDateBasisFor(invoiceType, invoiceDate, paymentTerms);
  const [dueDateWorkedOutFor, setDueDateWorkedOutFor] = useState<string | null>(null);
  if (dueDateWorkedOutFor !== dueDateBasis) {
    setDueDateWorkedOutFor(dueDateBasis);
    if (!invoiceTypeHasDueDate(invoiceType)) {
      setDueDate('');
    } else if (invoiceDate && paymentTerms !== 'custom') {
      setDueDate(calculatePaymentTermsDueDate(invoiceDate, paymentTerms));
    }
  }

  const loadData = async () => {
    setLoading(true);
    try {
      const settings = await getInvoiceSettings(businessId);
      if (settings) {
        setPaymentTerms(settings.default_payment_terms);
        setTaxRate(settings.default_tax_rate);
        if (settings.invoice_notes_template) {
          setNotes(settings.invoice_notes_template);
        }
        setLateFeesEnabled(settings.enable_late_fees);
        setLateFeeType(settings.late_fee_type);
        setLateFeeAmount(settings.late_fee_amount);
        setLateFeeGraceDays(settings.late_fee_grace_days);
      }

      if (invoice) {
        const fullInvoice = await getInvoice(invoice.id);
        if (fullInvoice) {
          setInvoiceType(fullInvoice.invoice_type);
          setClientName(fullInvoice.client_name);
          setClientEmail(fullInvoice.client_email);
          setClientPhone(fullInvoice.client_phone || '');
          setClientAddress(fullInvoice.client_address || '');
          setInvoiceDate(fullInvoice.invoice_date);
          setPaymentTerms(fullInvoice.payment_terms);
          setDueDate(fullInvoice.due_date || '');
          if (fullInvoice.due_date) {
            setDueDateWorkedOutFor(
              dueDateBasisFor(fullInvoice.invoice_type, fullInvoice.invoice_date, fullInvoice.payment_terms),
            );
          }
          setTaxRate(fullInvoice.tax_rate);
          setTaxOverride(fullInvoice.tax_override);
          setManualTaxAmount(fullInvoice.tax_amount);
          setNotes(fullInvoice.notes || '');
          setInternalNotes(fullInvoice.internal_notes || '');
          setLateFeesEnabled(fullInvoice.late_fee_enabled);
          setLateFeeType(fullInvoice.late_fee_type || 'fixed');
          setLateFeeAmount(fullInvoice.late_fee_amount || 0);
          setLateFeeGraceDays(fullInvoice.late_fee_grace_days || 5);

          if (fullInvoice.lineItems.length > 0) {
            setLineItems(
              fullInvoice.lineItems.map((item) => ({
                id: item.id,
                item_type: item.item_type,
                description: item.description,
                quantity: item.quantity,
                unit_price: item.unit_price,
                is_taxable: item.is_taxable,
              }))
            );
          }
        }
      } else if (initialData) {
        setClientName(initialData.client_name || '');
        setClientEmail(initialData.client_email || '');
        setClientPhone(initialData.client_phone || '');
        setClientAddress(initialData.client_address || '');
      }

      // Only on a new invoice: an existing one already has whatever discount
      // line it was saved with, and re-adding it would double the discount.
      if (!invoice) {
        const applied = await getAppliedCoupon({ inquiryId, jobId });
        if (applied) {
          const details = {
            code: applied.coupon_code,
            discount_type: applied.coupon_discount_type,
            discount_value: applied.coupon_discount_value,
          };
          setCoupon(details);
          setLineItems((previous) => [
            ...previous,
            {
              item_type: 'discount',
              description: couponLineDescription(details.code, details),
              quantity: 1,
              // A percentage is priced off the other lines above; a flat amount
              // is already known.
              unit_price: details.discount_type === 'percentage' ? 0 : -applied.coupon_discount_value,
              is_taxable: false,
              source: 'coupon',
            },
          ]);
        }
      }
    } catch (error) {
      console.error('Error loading data:', error);
      setMessage({ type: 'error', text: 'Failed to load invoice data' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void (async () => {
      await loadData();
    })();
  }, []);

  const addNewLineItem = () => {
    setLineItems([
      ...lineItems,
      { item_type: 'labor', description: '', quantity: 1, unit_price: 0, is_taxable: false },
    ]);
  };

  const removeLineItem = (index: number) => {
    setLineItems(lineItems.filter((_, i) => i !== index));
  };

  const updateLineItemField = (index: number, field: keyof LineItemForm, value: LineItemForm[keyof LineItemForm]) => {
    const updated = [...lineItems];
    updated[index] = { ...updated[index], [field]: value };

    if (field === 'item_type') {
      updated[index].is_taxable = value === 'material';
    }

    setLineItems(updated);
  };

  const calculateTotals = () => {
    const subtotal = lineItems.reduce((sum, item) => sum + item.quantity * item.unit_price, 0);
    const taxableAmount = lineItems
      .filter((item) => item.is_taxable)
      .reduce((sum, item) => sum + item.quantity * item.unit_price, 0);

    let taxAmount = 0;
    if (taxOverride) {
      taxAmount = manualTaxAmount;
    } else {
      taxAmount = (taxableAmount * taxRate) / 100;
    }

    const total = subtotal + taxAmount;

    return {
      subtotal: Math.round(subtotal * 100) / 100,
      taxableAmount: Math.round(taxableAmount * 100) / 100,
      taxAmount: Math.round(taxAmount * 100) / 100,
      total: Math.round(total * 100) / 100,
    };
  };

  const totals = calculateTotals();
  // An estimate is a quote, not a bill — no due date is collected or stored.
  const hasDueDate = invoiceTypeHasDueDate(invoiceType);

  const handleSave = async (sendEmail: boolean = false) => {
    if (saveInFlight.current) return;

    if (!clientName || (hasDueDate && !dueDate)) {
      setMessage({ type: 'error', text: 'Please fill in all required fields' });
      return;
    }

    if (clientPhone && !validatePhoneNumber(clientPhone)) {
      setMessage({ type: 'error', text: 'Please enter a valid phone number' });
      setPhoneError('Please enter a valid phone number (e.g., 615-555-1234)');
      return;
    }

    if (lineItems.length === 0 || lineItems.every((item) => !item.description)) {
      setMessage({ type: 'error', text: 'Please add at least one line item' });
      return;
    }

    saveInFlight.current = true;
    setSaving(true);
    setSaveAction(sendEmail ? 'send' : 'save');
    setMessage(null);

    try {
      let invoiceId = invoice?.id || savedInvoiceId || undefined;

      if (!invoiceId) {
        const newInvoice = await createInvoice({
          business_id: businessId,
          inquiry_id: inquiryId,
          job_id: jobId,
          invoice_type: invoiceType,
          client_name: clientName,
          client_email: clientEmail || undefined,
          client_phone: clientPhone || undefined,
          client_address: clientAddress || undefined,
          invoice_date: invoiceDate,
          due_date: hasDueDate ? dueDate : null,
          payment_terms: paymentTerms,
          tax_rate: taxRate,
          notes: notes || undefined,
          internal_notes: internalNotes || undefined,
          late_fee_enabled: lateFeesEnabled,
          late_fee_type: lateFeesEnabled ? lateFeeType : undefined,
          late_fee_amount: lateFeesEnabled ? lateFeeAmount : undefined,
          late_fee_grace_days: lateFeesEnabled ? lateFeeGraceDays : undefined,
        });
        invoiceId = newInvoice.id;
        setSavedInvoiceId(newInvoice.id);
      } else {
        await updateInvoice(invoiceId, {
          invoice_type: invoiceType,
          client_name: clientName,
          client_email: clientEmail || undefined,
          client_phone: clientPhone || undefined,
          client_address: clientAddress || undefined,
          invoice_date: invoiceDate,
          due_date: hasDueDate ? dueDate : null,
          payment_terms: paymentTerms,
          tax_rate: taxRate,
          tax_override: taxOverride,
          tax_amount: taxOverride ? manualTaxAmount : undefined,
          notes: notes || undefined,
          internal_notes: internalNotes || undefined,
          late_fee_enabled: lateFeesEnabled,
          late_fee_type: lateFeesEnabled ? lateFeeType : undefined,
          late_fee_amount: lateFeesEnabled ? lateFeeAmount : undefined,
          late_fee_grace_days: lateFeesEnabled ? lateFeeGraceDays : undefined,
        });
      }

      const existingInvoice = await getInvoice(invoiceId);
      const existingLineItemIds = existingInvoice?.lineItems.map((item) => item.id) || [];

      for (let i = 0; i < lineItems.length; i++) {
        const item = lineItems[i];
        if (!item.description) continue;

        if (item.id) {
          await updateLineItem(item.id, {
            item_type: item.item_type,
            description: item.description,
            quantity: item.quantity,
            unit_price: item.unit_price,
            is_taxable: item.is_taxable,
            display_order: i,
          });
        } else {
          await addLineItem({
            invoice_id: invoiceId,
            item_type: item.item_type,
            description: item.description,
            quantity: item.quantity,
            unit_price: item.unit_price,
            is_taxable: item.is_taxable,
            display_order: i,
          });
        }
      }

      const currentLineItemIds = lineItems.filter((item) => item.id).map((item) => item.id);
      const deletedIds = existingLineItemIds.filter((id) => !currentLineItemIds.includes(id));
      for (const id of deletedIds) {
        await deleteLineItem(id);
      }

      if (sendEmail) {
        const trimmedEmail = clientEmail.trim();
        if (!trimmedEmail) {
          throw new Error('Add a customer email before sending the invoice.');
        }
        if (!existingInvoice?.client_id || !existingInvoice?.organization_id) {
          throw new Error(
            `This invoice isn't linked to a saved customer record for ${trimmedEmail}. Add this person as a Customer with a matching email first, then Save & Send again.`
          );
        }

        const result = await sendInvoiceEmail({
          clientId: existingInvoice.client_id,
          organizationId: existingInvoice.organization_id,
          invoiceId,
          overrideEmail: trimmedEmail,
        });

        if (!result.success) {
          if (result.error === 'cooldown') {
            const mins = Math.max(1, Math.ceil((result.remainingSeconds || 0) / 60));
            throw new Error(`An invoice email was already sent to this customer recently. Try again in about ${mins} minute${mins === 1 ? '' : 's'}.`);
          }
          if (result.error === 'no_email') {
            throw new Error('This customer has no email on file. Add one and try again.');
          }
          throw new Error(result.error || 'Failed to send the invoice email.');
        }
      }

      setMessage({
        type: 'success',
        text: sendEmail ? 'Invoice saved and sent!' : 'Invoice saved successfully!',
      });

      setTimeout(() => {
        onSaved();
        onClose();
      }, 1000);
    } catch (error) {
      console.error('Error saving invoice:', error);
      const errorMessage = error instanceof Error ? error.message : 'Failed to save invoice. Please try again.';
      setMessage({ type: 'error', text: errorMessage });
    } finally {
      saveInFlight.current = false;
      setSaving(false);
      setSaveAction(null);
    }
  };

  const handleDownloadPDF = async () => {
    if (!invoice) {
      setMessage({ type: 'error', text: 'Please save the invoice before downloading PDF.' });
      return;
    }

    setDownloading(true);
    try {
      const fullInvoice = await getInvoice(invoice.id);
      if (!fullInvoice) {
        throw new Error('Invoice not found');
      }

      const businessInfo = await BusinessService.getBusinessInfo();
      if (!businessInfo) {
        throw new Error('Business information not found');
      }

      await downloadInvoicePDF(
        {
          ...fullInvoice,
          lineItems: fullInvoice.lineItems || [],
          payments: fullInvoice.payments || [],
        },
        {
          name: businessInfo.name,
          phone: businessInfo.phone,
          email: businessInfo.email,
          website: businessInfo.website,
        }
      );

      setMessage({ type: 'success', text: 'PDF downloaded successfully!' });
    } catch (error) {
      console.error('Error downloading PDF:', error);
      setMessage({ type: 'error', text: 'Failed to download PDF. Please try again.' });
    } finally {
      setDownloading(false);
    }
  };

  if (loading) {
    return (
      <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
        <div className="bg-white rounded-xl p-8">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-emerald-600 mx-auto"></div>
          <p className="text-slate-600 mt-4">Loading invoice...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-end sm:items-center justify-center z-50">
      <div className="bg-white rounded-t-xl sm:rounded-xl max-w-6xl w-full flex flex-col max-h-dvh sm:max-h-[90vh] sm:my-8">
        <div className="flex items-center justify-between p-6 border-b border-slate-200 shrink-0">
          <div>
            <h2 className="text-2xl font-bold text-slate-900">
              {invoice ? 'Edit Invoice' : 'Create Invoice'}
            </h2>
            {invoice && <p className="text-sm text-slate-600 mt-1">{invoice.invoice_number}</p>}
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-500 hover:bg-slate-100 rounded-lg transition-colors"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto">
        {message && (
          <div
            className={`mx-6 mt-6 p-4 rounded-lg flex items-start gap-3 ${
              message.type === 'success'
                ? 'bg-emerald-50 border border-emerald-200'
                : 'bg-red-50 border border-red-200'
            }`}
          >
            {message.type === 'success' ? (
              <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
            )}
            <p className={`text-sm ${message.type === 'success' ? 'text-emerald-800' : 'text-red-800'}`}>
              {message.text}
            </p>
          </div>
        )}

        <div className="p-6 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <h3 className="text-lg font-semibold text-slate-900 mb-4">Invoice Details</h3>

              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-2">Invoice Type</label>
                  <select name="invoiceType"
                    value={invoiceType}
                    onChange={(e) => setInvoiceType(e.target.value as typeof invoiceType)}
                    className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                  >
                    {INVOICE_TYPES.map((type) => (
                      <option key={type.value} value={type.value}>
                        {type.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="block text-sm font-medium text-slate-700">Invoice Date</label>
                    <button
                      type="button"
                      onClick={() => {
                        const today = new Date();
                        const year = today.getFullYear();
                        const month = String(today.getMonth() + 1).padStart(2, '0');
                        const day = String(today.getDate()).padStart(2, '0');
                        setInvoiceDate(`${year}-${month}-${day}`);
                      }}
                      className="text-xs text-emerald-600 hover:text-emerald-700 font-medium"
                    >
                      Set to Today
                    </button>
                  </div>
                  <input name="invoiceDate"
                    type="date"
                    value={invoiceDate}
                    onChange={(e) => setInvoiceDate(e.target.value)}
                    className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                    required
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-2">Payment Terms</label>
                  <select name="paymentTerms"
                    value={paymentTerms}
                    onChange={(e) => setPaymentTerms(e.target.value)}
                    className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                  >
                    {PAYMENT_TERMS_OPTIONS.map((term) => (
                      <option key={term.value} value={term.value}>
                        {term.label}
                      </option>
                    ))}
                  </select>
                </div>

                {hasDueDate && (
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-2">Due Date</label>
                    <input name="dueDate"
                      type="date"
                      value={dueDate}
                      onChange={(e) => setDueDate(e.target.value)}
                      className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                      required
                    />
                  </div>
                )}
              </div>
            </div>

            <div>
              <h3 className="text-lg font-semibold text-slate-900 mb-4">Customer Information</h3>

              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-2">Customer</label>
                  <ClientPicker
                    organizationId={organizationId}
                    selectedClientId={pickedClient?.id ?? null}
                    selectedClientDetails={pickedClient}
                    onSelect={handleClientSelected}
                    onClear={handleClientCleared}
                    newClientSeed={{
                      name: clientName || undefined,
                      email: clientEmail || undefined,
                      phone: clientPhone || undefined,
                      address: clientAddress || undefined,
                    }}
                    disabled={saving}
                  />
                  <p className="mt-1.5 text-xs text-slate-500">
                    {pickedClient
                      ? 'Their details are filled in below and stay editable.'
                      : 'Pick a saved customer or add a new one, or just type the details in below.'}
                  </p>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-2">Name *</label>
                  <input name="clientName"
                    type="text"
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                    required
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-2">Email</label>
                  <input name="clientEmail"
                    type="email"
                    value={clientEmail}
                    onChange={(e) => setClientEmail(e.target.value)}
                    className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-2">Phone</label>
                  <input name="clientPhone"
                    type="tel"
                    value={clientPhone}
                    onChange={(e) => {
                      const formatted = formatPhoneNumber(e.target.value);
                      setClientPhone(formatted);

                      if (formatted && !validatePhoneNumber(formatted)) {
                        setPhoneError('Please enter a valid phone number (e.g., 615-555-1234)');
                      } else {
                        setPhoneError('');
                      }
                    }}
                    onBlur={() => {
                      if (clientPhone && !validatePhoneNumber(clientPhone)) {
                        setPhoneError('Please enter a valid phone number (e.g., 615-555-1234)');
                      }
                    }}
                    placeholder="615-555-1234"
                    maxLength={12}
                    className={`w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 ${
                      phoneError ? 'border-red-500' : 'border-slate-300'
                    }`}
                  />
                  {phoneError && (
                    <p className="text-sm text-red-600 mt-1">{phoneError}</p>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-2">Billing Address</label>
                  <textarea name="clientAddress"
                    value={clientAddress}
                    onChange={(e) => setClientAddress(e.target.value)}
                    rows={3}
                    className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                  />
                </div>
              </div>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-slate-900">Line Items</h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setLineItems([...lineItems, { item_type: 'discount', description: 'Referral Credit Discount', quantity: 1, unit_price: -25, is_taxable: false }])}
                  className="flex items-center gap-2 px-3 py-2 bg-blue-50 text-blue-700 border border-blue-200 rounded-lg hover:bg-blue-100 transition-colors text-sm font-medium"
                >
                  <Gift className="w-4 h-4" />
                  Referral Credit
                </button>
                <button
                  type="button"
                  onClick={addNewLineItem}
                  className="flex items-center gap-2 px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition-colors text-sm"
                >
                  <Plus className="w-4 h-4" />
                  Add Line Item
                </button>
              </div>
            </div>

            {lineItems.length > 0 && (
              <div className="grid grid-cols-12 gap-3 px-4 pb-2 mb-2">
                <div className="col-span-2">
                  <label className="text-xs font-semibold text-slate-600 uppercase tracking-wide">Type</label>
                </div>
                <div className="col-span-5">
                  <label className="text-xs font-semibold text-slate-600 uppercase tracking-wide">Description</label>
                </div>
                <div className="col-span-2">
                  <label className="text-xs font-semibold text-slate-600 uppercase tracking-wide">Quantity</label>
                </div>
                <div className="col-span-2">
                  <label className="text-xs font-semibold text-slate-600 uppercase tracking-wide">Unit Price</label>
                </div>
                <div className="col-span-1"></div>
              </div>
            )}

            <div className="space-y-3">
              {lineItems.map((item, index) => (
                <div key={index} className="bg-slate-50 p-4 rounded-lg space-y-3">
                  <div className="grid grid-cols-12 gap-3">
                    <div className="col-span-2">
                      <select name="item_type"
                        value={item.item_type}
                        onChange={(e) => updateLineItemField(index, 'item_type', e.target.value)}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 text-sm"
                      >
                        <option value="labor">Labor</option>
                        <option value="material">Material</option>
                        <option value="other">Other</option>
                        <option value="discount">Discount</option>
                      </select>
                    </div>
                    <div className="col-span-5">
                      <input name="description"
                        type="text"
                        value={item.description}
                        onChange={(e) => updateLineItemField(index, 'description', e.target.value)}
                        placeholder="e.g., 5-piece bedroom set assembly"
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 text-sm"
                      />
                    </div>
                    <div className="col-span-2">
                      <select
                        name="quantity"
                        value={item.quantity}
                        onChange={(e) => updateLineItemField(index, 'quantity', parseInt(e.target.value))}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 text-sm"
                      >
                        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                          <option key={n} value={n}>{n}</option>
                        ))}
                      </select>
                    </div>
                    <div className="col-span-2">
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 transform -translate-y-1/2 text-slate-500 text-sm">$</span>
                        <input name="unit_price"
                          type="number"
                          value={item.unit_price}
                          onChange={(e) => updateLineItemField(index, 'unit_price', parseFloat(e.target.value) || 0)}
                          placeholder="0.00"
                          min="0"
                          step="0.01"
                          className="w-full pl-7 pr-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 text-sm"
                        />
                      </div>
                    </div>
                    <div className="col-span-1 flex items-center justify-center">
                      <button
                        type="button"
                        onClick={() => removeLineItem(index)}
                        className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                        title="Remove line item"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center gap-4 text-sm">
                    <label className="flex items-center gap-2">
                      <input name="is_taxable"
                        type="checkbox"
                        checked={item.is_taxable}
                        onChange={(e) => updateLineItemField(index, 'is_taxable', e.target.checked)}
                        className="w-4 h-4 text-emerald-600 border-slate-300 rounded focus:ring-emerald-500"
                      />
                      <span className="text-slate-700">Taxable (TN materials only)</span>
                    </label>
                    <span className="text-slate-600 font-medium">
                      Line Total: ${(item.quantity * item.unit_price).toFixed(2)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">Notes (customer-facing)</label>
                <textarea name="notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={4}
                  className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                  placeholder="Thank you for your business!"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">Internal Notes (admin only)</label>
                <textarea name="internalNotes"
                  value={internalNotes}
                  onChange={(e) => setInternalNotes(e.target.value)}
                  rows={3}
                  className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                  placeholder="Internal notes..."
                />
              </div>
            </div>

            <div>
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-6">
                <h3 className="text-lg font-semibold text-slate-900 mb-4">Invoice Summary</h3>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-slate-600">Subtotal:</span>
                    <span className="font-medium">${totals.subtotal.toFixed(2)}</span>
                  </div>
                  {totals.taxableAmount > 0 && (
                    <div className="flex justify-between text-xs text-slate-500">
                      <span>Taxable Amount:</span>
                      <span>${totals.taxableAmount.toFixed(2)}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-slate-600">Tax ({taxRate}%):</span>
                    <span className="font-medium">${totals.taxAmount.toFixed(2)}</span>
                  </div>
                  <div className="border-t border-slate-300 pt-2 mt-2"></div>
                  <div className="flex justify-between text-lg">
                    <span className="font-semibold text-slate-900">Total:</span>
                    <span className="font-bold text-emerald-600">${totals.total.toFixed(2)}</span>
                  </div>
                </div>

                <div className="mt-4 pt-4 border-t border-slate-300">
                  <label className="flex items-center gap-2 text-sm">
                    <input name="taxOverride"
                      type="checkbox"
                      checked={taxOverride}
                      onChange={(e) => setTaxOverride(e.target.checked)}
                      className="w-4 h-4 text-emerald-600 border-slate-300 rounded focus:ring-emerald-500"
                    />
                    <span className="text-slate-700">Override Tax Amount</span>
                  </label>
                  {taxOverride && (
                    <input name="manualTaxAmount"
                      type="number"
                      value={manualTaxAmount}
                      onChange={(e) => setManualTaxAmount(parseFloat(e.target.value) || 0)}
                      placeholder="Manual tax amount"
                      min="0"
                      step="0.01"
                      className="w-full mt-2 px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 text-sm"
                    />
                  )}
                </div>
              </div>

              <div className="mt-4 p-4 bg-blue-50 border border-blue-200 rounded-lg">
                <label className="flex items-center gap-2 text-sm mb-3">
                  <input name="lateFeesEnabled"
                    type="checkbox"
                    checked={lateFeesEnabled}
                    onChange={(e) => setLateFeesEnabled(e.target.checked)}
                    className="w-4 h-4 text-emerald-600 border-slate-300 rounded focus:ring-emerald-500"
                  />
                  <span className="text-slate-700 font-medium">Enable Late Fees</span>
                </label>
                {lateFeesEnabled && (
                  <div className="space-y-3 ml-6">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Late Fee Type & Amount
                      </label>
                      <div className="flex gap-2">
                        <select name="lateFeeType"
                          value={lateFeeType}
                          onChange={(e) => setLateFeeType(e.target.value as 'fixed' | 'percentage')}
                          className="px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                        >
                          <option value="fixed">Fixed Amount ($)</option>
                          <option value="percentage">Percentage (%)</option>
                        </select>
                        <div className="flex-1 relative">
                          {lateFeeType === 'fixed' && (
                            <span className="absolute left-3 top-1/2 transform -translate-y-1/2 text-slate-500 text-sm">
                              $
                            </span>
                          )}
                          <input name="lateFeeAmount"
                            type="number"
                            value={lateFeeAmount}
                            onChange={(e) => setLateFeeAmount(parseFloat(e.target.value) || 0)}
                            placeholder={lateFeeType === 'fixed' ? '25.00' : '5.0'}
                            min="0"
                            step="0.01"
                            className={`w-full ${
                              lateFeeType === 'fixed' ? 'pl-7' : 'pl-3'
                            } pr-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500`}
                          />
                          {lateFeeType === 'percentage' && (
                            <span className="absolute right-3 top-1/2 transform -translate-y-1/2 text-slate-500 text-sm">
                              %
                            </span>
                          )}
                        </div>
                      </div>
                      <p className="text-xs text-slate-500 mt-1">
                        {lateFeeType === 'fixed'
                          ? 'A fixed dollar amount will be added to overdue invoices'
                          : 'A percentage of the total invoice amount will be added'}
                      </p>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Grace Period (Days After Due Date)
                      </label>
                      <input name="lateFeeGraceDays"
                        type="number"
                        value={lateFeeGraceDays}
                        onChange={(e) => setLateFeeGraceDays(parseInt(e.target.value) || 0)}
                        placeholder="5"
                        min="0"
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                      />
                      <p className="text-xs text-slate-500 mt-1">
                        Late fee applies {lateFeeGraceDays} day{lateFeeGraceDays !== 1 ? 's' : ''} after the
                        due date
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
        </div>

        <div className="flex flex-col gap-3 p-4 sm:p-6 border-t border-slate-200 sm:flex-row sm:items-center sm:justify-between shrink-0" style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}>
          {invoice && (
            <button
              type="button"
              onClick={handleDownloadPDF}
              className="w-full sm:w-auto px-4 py-3 sm:py-2 bg-slate-700 text-white rounded-lg text-sm font-medium hover:bg-slate-800 transition-colors flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
              disabled={downloading || saving}
            >
              {downloading ? (
                <>
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                  Downloading...
                </>
              ) : (
                <>
                  <Download className="w-4 h-4" />
                  Download PDF
                </>
              )}
            </button>
          )}
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 sm:ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="w-full sm:w-auto px-4 py-3 sm:py-2 bg-slate-200 text-slate-700 rounded-lg text-sm font-medium hover:bg-slate-300 transition-colors text-center"
              disabled={saving || downloading}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => handleSave(false)}
              className="w-full sm:w-auto px-4 py-3 sm:py-2 bg-slate-700 text-white rounded-lg text-sm font-medium hover:bg-slate-800 transition-colors flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
              disabled={saving || downloading}
            >
              {saveAction === 'save' ? (
                <>
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                  Saving...
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  {invoice ? 'Save Changes' : 'Save Invoice'}
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => handleSave(true)}
              className="w-full sm:w-auto px-4 py-3 sm:py-2 bg-emerald-600 text-white rounded-lg text-sm font-medium hover:bg-emerald-700 transition-colors flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
              disabled={saving || downloading}
            >
              {saveAction === 'send' ? (
                <>
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                  Sending...
                </>
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  Save &amp; Send
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

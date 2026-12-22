# Compliance page

An owner-only page at **Admin > Compliance** (`/admin/compliance`, under
System & Tools) showing how ready the business is for HIPAA, SOC 2 and
ISO 27001. It never says "compliant" or "certified": only an auditor or a
lawyer can.

| Part | Where it comes from |
| --- | --- |
| Live checks | `get_compliance_facts(organization_id)`, a database function that returns counts and yes/no answers only. `buildLiveChecks` in `src/utils/compliance.ts` turns them into advice |
| Checklist wording and how often to re-check | `CHECKLIST` in `src/utils/compliance.ts` |
| Checklist answers, notes and dates | `compliance_item_status` table, owners only. Each change is also written to the activity log |

- An item marked done goes back to **Check again** after its review period.
- Editing a note does not count as re-checking an item.
- Do not rename an item's `key`: saved answers are stored against it.
- The one-year limit in the record-age check matches section 8 of the privacy
  policy. Change both together.
- This repository is public. Keep real findings on the page or in its notes,
  not in the code, tests or this file.

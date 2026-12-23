import { Star } from 'lucide-react';
import { quoteSeconds, type Quote } from '../../../utils/yearInReviewQuotes';

/** A note taped to the page. In the story its words light up one by one, like lyrics. */
export default function QuoteNote({ quote, sing = false, tilt = -1.5 }: { quote: Quote; sing?: boolean; tilt?: number }) {
  const words = quote.short.split(' ');
  // All lit with time left over to look at the whole thing.
  const pace = (quoteSeconds(quote.short) - 2.5) / words.length;
  return (
    <figure className={`yr-note relative px-5 pb-5 pt-8 ${sing ? 'yr-slap sm:px-8 sm:pb-8 sm:pt-10' : ''}`} style={{ rotate: `${tilt}deg` }}>
      <span className="yr-packing-tape" aria-hidden="true" />
      <div className="flex gap-1 text-[#e09a1f]" role="img" aria-label="Five stars">
        {[0, 1, 2, 3, 4].map(i => (
          <Star
            key={i}
            className={sing ? 'yr-pop h-7 w-7 sm:h-8 sm:w-8' : 'h-5 w-5'}
            fill="currentColor"
            style={sing ? { animationDelay: `${0.3 + i * 0.1}s` } : undefined}
          />
        ))}
      </div>
      <blockquote className={`mt-3 font-display text-pretty ${sing ? 'yr-quote font-bold' : 'text-base leading-relaxed'}`}>
        {sing ? (
          <>“{words.map((word, i) => (
            <span key={i} className="yr-word" style={{ animationDelay: `${0.7 + i * pace}s` }}>{word}{i < words.length - 1 && ' '}</span>
          ))}”</>
        ) : `“${quote.text}”`}
      </blockquote>
      <figcaption className={`mt-4 font-semibold text-[#5b4a36] ${sing ? 'text-base' : 'text-sm'}`}>A customer, {quote.when}</figcaption>
    </figure>
  );
}

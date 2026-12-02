import { ArrowLeft, ArrowRightLeft } from "lucide-react";
import { useSWR } from "../../lib/swr";
import { api } from "../../services/api";
import type { ExchangeRateQuote } from "../../types";
import NumberInput from "../ui/NumberInput";
import Select from "../ui/Select";

interface Props {
  amount: number;
  currency: string;
  currencies: string[];
  targetCurrency: string | null;
  targetCountry: string | null;
  onAmount: (amount: number) => void;
  onCurrency: (currency: string) => void;
  onUse: (amount: number, currency: string) => void;
}

function money(amount: number, currency: string) {
  return new Intl.NumberFormat(undefined, { style: "currency", currency, maximumFractionDigits: 2 }).format(amount);
}

/** A separate, live-updating side panel; its converted amount can be applied to the trip form. */
export default function BudgetConverter({
  amount, currency, currencies, targetCurrency, targetCountry, onAmount, onCurrency, onUse,
}: Props) {
  const same = !!targetCurrency && currency === targetCurrency;
  const key = targetCurrency && !same ? `exchange-rate:${currency}:${targetCurrency}` : null;
  const quote = useSWR<ExchangeRateQuote>(key, () => api.exchangeRate(currency, targetCurrency!), { dedupeMs: 60 * 60_000 });
  const rate = same ? 1 : quote.data?.rate;
  const converted = rate === undefined ? null : Math.round(amount * rate * 100) / 100;
  const currencyOptions = currencies.map((code) => ({ value: code, label: code }));

  return (
    <section className="budget-converter" aria-labelledby="budget-converter-title">
      <header className="converter-head">
        <span className="converter-icon" aria-hidden><ArrowRightLeft size={14} /></span>
        <div>
          <h3 id="budget-converter-title">Currency converter</h3>
          <p className="small muted">Your budget in the destination currency.</p>
        </div>
      </header>

      <label className="field converter-field">
        <span className="pass-label">You have</span>
        <NumberInput min={0} value={amount} onValue={onAmount} aria-label="Amount in your currency" />
      </label>
      <div className="field converter-field">
        <span className="pass-label">Your currency</span>
        <Select label="Your currency" value={currency} onChange={onCurrency} options={currencyOptions}
                searchable={currencyOptions.length > 8} />
      </div>

      <div className="converter-result" aria-live="polite" aria-atomic="true">
        <span className="pass-label converter-target">Trip currency{targetCountry ? ` · ${targetCountry}` : ""}</span>
        {!targetCurrency ? (
          <p className="small muted">Choose a city to see its suggested currency.</p>
        ) : converted === null ? (
          quote.error ? (
            <div className="converter-error" role="alert">
              <span>{quote.error.message}</span>
              <button type="button" className="link" onClick={() => void quote.refresh()}>Retry</button>
            </div>
          ) : <p className="small muted"><span className="spinner" aria-hidden /> Getting the latest reference rate…</p>
        ) : (
          <>
            <strong className="converter-amount">{money(converted, targetCurrency)}</strong>
            {same ? <p className="small muted">Same currency · no conversion needed.</p> : (
              <>
                <p className="converter-rate num">1 {currency} = {rate!.toLocaleString(undefined, { maximumSignificantDigits: 7 })} {targetCurrency}</p>
                <p className="converter-source small muted">
                  {quote.data?.source}{quote.data?.as_of ? ` · ${quote.data.as_of}` : ""}
                </p>
              </>
            )}
            <button type="button" className="btn btn-primary converter-apply" aria-label="Apply converted budget to trip form"
                    onClick={() => onUse(converted, targetCurrency)} disabled={amount <= 0}>
              <ArrowLeft size={15} aria-hidden /> Apply to form
            </button>
          </>
        )}
      </div>
      <p className="converter-foot small muted">Daily reference rates; bank and card rates may differ.</p>
    </section>
  );
}

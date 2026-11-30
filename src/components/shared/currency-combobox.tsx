"use client";

import { useCallback, useMemo } from "react";

import { type CurrencyChoice, currencyLabel, currencyOption, PREFERRED_CURRENCIES, searchCurrencies } from "@/lib/currencies";

import { SearchCombobox } from "./search-combobox";

type CurrencyItem = CurrencyChoice & { value: string; label: string };

/**
 * The searchable currency picker of the supplier form (backend docs/supplier-currency.md): a SearchCombobox over the
 * currencies, found by code, name or symbol, each shown as "CNY – Chinese yuan (¥)". The preferred currencies come
 * first while nothing is typed, so nobody scrolls through 150 rows. Orchestrator-owned.
 */
export function CurrencyCombobox({
  id,
  value,
  onChange,
  currencies,
  preferred = PREFERRED_CURRENCIES,
  invalid = false,
  disabled = false,
  placeholder = "Select currency",
}: {
  id: string;
  value: string;
  onChange: (code: string) => void;
  currencies: readonly CurrencyChoice[];
  preferred?: readonly string[];
  invalid?: boolean;
  disabled?: boolean;
  placeholder?: string;
}) {
  const options = useMemo<CurrencyItem[]>(() => currencies.map((currency) => ({ ...currency, value: currency.code, label: currencyOption(currency) })), [currencies]);
  const search = useCallback((items: readonly CurrencyItem[], query: string) => searchCurrencies(items, query, preferred), [preferred]);
  return (
    <SearchCombobox
      id={id}
      value={value}
      onChange={onChange}
      options={options}
      search={search}
      renderOption={(currency) => (
        <>
          <span className="w-11 shrink-0 font-bold">{currency.code}</span>
          <span className="min-w-0 flex-1 truncate">{currency.name}</span>
          <span className="shrink-0 text-muted-foreground">{currency.symbol}</span>
        </>
      )}
      // A saved code the loaded list lacks (the list failed to load) still shows: "CNY (¥)".
      unknownText={currencyLabel}
      invalid={invalid}
      disabled={disabled}
      placeholder={placeholder}
      searchLabel="Search currencies"
      searchPlaceholder="Search by code, name or symbol"
      listLabel="Currencies"
      noMatch={(query) => `No currency matches “${query}”.`}
      empty="The currency list could not be loaded. Close and try again."
    />
  );
}

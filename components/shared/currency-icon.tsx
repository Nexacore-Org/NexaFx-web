import Image from "next/image";
import { formatCode, getCurrency } from "@/lib/currencies";

export function CurrencyIcon({ code }: { code: string }) {
  const currency = getCurrency(code);

  if (currency && currency.icon) {
    return (
      <Image
        src={currency.icon}
        alt={`${currency.name} icon`}
        width={20}
        height={20}
        style={{ display: "inline-block" }}
        onError={e => {
          e.target.onError = undefined;
          e.target.src = "/currencies/placeholder.svg";
        }}
      />
    );
  }

  // Fallback to a generic badge with the code
  return (
    <span
      className="inline-flex items-center rounded-full px-2 py-1 text-xs font-medium"
      style={{
        background: "theme('colors.200')",
        color: "theme('colors.800')",
      }}
    >
      {formatCode(code)}
    </span>
  );
}

type ReflectionProps = {
  arabic: string;
  english?: string;
  source?: string;
  ornament?: "quran" | "hadith" | "none";
  tone?: "light" | "dark";
  compact?: boolean;
  className?: string;
};

export function Reflection({
  arabic,
  english,
  source,
  ornament = "none",
  tone = "light",
  compact = false,
  className = "",
}: ReflectionProps) {
  const isDark = tone === "dark";
  const [opening, closing] =
    ornament === "quran" ? ["﴿", "﴾"] : ornament === "hadith" ? ["«", "»"] : ["", ""];

  return (
    <aside
      className={[
        "reflection min-w-0 border-t",
        compact ? "pt-1.5" : "pt-3",
        isDark ? "border-[#FAF6EE]/15" : "border-[#C9A227]/20",
        className,
      ].join(" ")}
    >
      <p
        dir="rtl"
        lang="ar"
        className={[
          "font-amiri",
           compact ? "text-[18px] leading-[1.75]" : "text-[20px] leading-[1.9]",
          isDark ? "text-[#FAF6EE]/95" : "text-[#1C2433]",
        ].join(" ")}
      >
        {opening && <span className="text-[#C9A227]">{opening}</span>}
        {arabic}
        {closing && <span className="text-[#C9A227]">{closing}</span>}
      </p>
      {english && (
        <p className={[
           compact ? "mt-1 text-[15px] leading-snug sm:text-base" : "mt-1 text-[15px] leading-relaxed sm:text-base",
           isDark ? "text-[#FAF6EE]/90" : "text-muted-foreground",
        ].join(" ")}>
          {english}
        </p>
      )}
      {source && (
        <p
          dir="rtl"
          lang="ar"
          className={[
            "font-sans",
             compact ? "mt-1 text-[13px] leading-snug" : "mt-1 text-[13px] leading-relaxed",
             isDark ? "text-[#FAF6EE]/80" : "text-muted-foreground",
          ].join(" ")}
        >
          {source}
        </p>
      )}
    </aside>
  );
}

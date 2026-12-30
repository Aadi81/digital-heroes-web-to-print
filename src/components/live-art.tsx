"use client";

import { useId, useMemo } from "react";
import type { FontMap } from "@/lib/print/fit";
import { mockupSvg, SAMPLE_ROW } from "@/lib/print/mockup";
import type { Config, DesignDoc, ProductParams, VarRow } from "@/lib/types";

/** Browser-side product mockup, redrawn as the design changes. */
export function LiveArt({ params, config, doc, fonts, row = SAMPLE_ROW, urls, title, className = "" }: {
  params: ProductParams; config: Config; doc: DesignDoc; fonts: FontMap; row?: VarRow; urls?: Record<string, string>; title?: string; className?: string;
}) {
  const uid = useId().replace(/\W/g, "");
  const svg = useMemo(() => mockupSvg({ uid, doc, config, params, fonts, row, title, href: (p) => urls?.[p] }), [uid, doc, config, params, fonts, row, title, urls]);
  return <div className={`art ${className}`} dangerouslySetInnerHTML={{ __html: svg }} />;
}

import { Bike, Factory, FileCheck2, FilePen, Hash, PackageCheck, PackageOpen, Quote, Scissors, ShoppingCart, Stamp, Tag, Trophy, type LucideIcon } from "lucide-react";
import type { Stage } from "@/lib/types";

const DIVISION: Record<string, LucideIcon> = { labels: Tag, "race-numbers": Hash, "mtb-boards": Bike, stamps: Stamp, trophies: Trophy, "laser-cut": Scissors };
const STAGE: Record<Stage, LucideIcon> = { quote: Quote, order: ShoppingCart, artwork: FilePen, proof: FileCheck2, production: Factory, completed: PackageCheck };

/** A division added later without an icon of its own gets the parcel. */
export function DivisionIcon({ slug, className }: { slug: string; className?: string }) { const I = DIVISION[slug] ?? PackageOpen; return <I className={className} aria-hidden="true" />; }
export function StageIcon({ stage, className }: { stage: Stage; className?: string }) { const I = STAGE[stage]; return <I className={className} aria-hidden="true" />; }

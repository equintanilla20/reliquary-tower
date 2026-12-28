import type { Metadata } from "next";
import { DeckDetailView } from "@/components/deck/DeckDetailView";
import { getDeckMetadata } from "@/lib/seo";

interface DeckPageProps {
  params: Promise<{ deckId: string }>;
}

export async function generateMetadata({
  params,
}: DeckPageProps): Promise<Metadata> {
  const { deckId } = await params;
  return getDeckMetadata(deckId);
}

export default async function DeckPage({ params }: DeckPageProps) {
  const { deckId } = await params;
  return <DeckDetailView deckId={deckId} />;
}

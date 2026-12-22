import { DeckDetailView } from "@/components/deck/DeckDetailView";

interface DeckPageProps {
  params: Promise<{ deckId: string }>;
}

export default async function DeckPage({ params }: DeckPageProps) {
  const { deckId } = await params;
  return <DeckDetailView deckId={deckId} />;
}

import { CardDetailView } from "@/components/card/CardDetailView";

interface CardPageProps {
  params: Promise<{ cardId: string }>;
}

export default async function CardPage({ params }: CardPageProps) {
  const { cardId } = await params;
  return <CardDetailView cardId={cardId} />;
}

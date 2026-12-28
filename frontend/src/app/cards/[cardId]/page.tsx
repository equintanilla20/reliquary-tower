import type { Metadata } from "next";
import { CardDetailView } from "@/components/card/CardDetailView";
import { getCardMetadata } from "@/lib/seo";

interface CardPageProps {
  params: Promise<{ cardId: string }>;
}

export async function generateMetadata({
  params,
}: CardPageProps): Promise<Metadata> {
  const { cardId } = await params;
  return getCardMetadata(cardId);
}

export default async function CardPage({ params }: CardPageProps) {
  const { cardId } = await params;
  return <CardDetailView cardId={cardId} />;
}

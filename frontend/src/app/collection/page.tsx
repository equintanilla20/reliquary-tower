import { Suspense } from "react";
import { CollectionHubView } from "@/components/collection/CollectionHubView";

function CollectionFallback() {
  return (
    <div className="space-y-6" aria-label="Loading collection">
      <div className="cyber-panel h-24 animate-pulse rounded-2xl" />
      <div className="cyber-panel h-72 animate-pulse rounded-xl" />
    </div>
  );
}

export default function CollectionPage() {
  return (
    <Suspense fallback={<CollectionFallback />}>
      <CollectionHubView />
    </Suspense>
  );
}

'use client';

import { useEffect, useMemo, useState } from 'react';
import { collection, doc, onSnapshot, query, where, type DocumentData, type Firestore } from 'firebase/firestore';
import { widgetSelection } from '@/lib/widget-selection';

type Testimonial = DocumentData & { id: string; status: unknown };

// Os consumidores remontam ao trocar de empresa ou mural.
export function useWidget(db: Firestore | null, businessId: string | null, widgetId: string) {
  const [widgetData, setWidget] = useState<DocumentData | null>();
  const [approvedTestimonials, setRows] = useState<Testimonial[]>();
  const [failed, setFailed] = useState(false);
  const [synced, setSynced] = useState(false);

  useEffect(() => {
    if (!db || !businessId || !widgetId) return;
    const business = doc(db, 'businesses', businessId);
    const stopWidget = onSnapshot(doc(business, 'widgets', widgetId),
      snap => setWidget(snap.data() ?? null),
      () => setFailed(true));
    const approved = query(collection(business, 'testimonials'), where('status', '==', 'approved'));
    const stopRows = onSnapshot(approved, { includeMetadataChanges: true }, snap => {
      setSynced(!snap.metadata.fromCache && !snap.metadata.hasPendingWrites);
      setRows(snap.docs.map(row => ({ ...row.data(), id: row.id, status: row.get('status') })));
    }, () => setFailed(true));
    return () => {
      stopWidget();
      stopRows();
    };
  }, [db, businessId, widgetId]);

  const filteredTestimonials = useMemo(() =>
    widgetSelection(widgetData?.selectedTestimonialIds, approvedTestimonials ?? []),
    [widgetData, approvedTestimonials]);
  const loading = !failed && (widgetData === undefined || approvedTestimonials === undefined);
  return { widgetData: failed ? null : widgetData, approvedTestimonials, filteredTestimonials, loading, synced };
}

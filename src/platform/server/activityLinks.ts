import 'server-only';
import { revalidateTag } from 'next/cache';
import { supabaseAdmin } from './supabaseAdmin';

/**
 * Links between hub event activities (clc_event_activities) and app objects, as agreed in
 * docs/event-activities.md. The link lives on the activity row (app_id, app_ref). Apps call
 * these helpers instead of importing from src/hub. Every write refreshes the hub cache.
 */
const HUB_TAG = 'clc-hub';
const refreshHub = () => revalidateTag(HUB_TAG, { expire: 0 });

export interface LinkableActivity {
  id: string;
  title: string;
  kind: string;
  startsAt: string;
  eventId: string;
  eventTitle: string;
  eventSlug: string;
  /** Already linked to this app object. */
  linked: boolean;
  /** Linked to another object (of this or another app). */
  taken: boolean;
}

interface ActivityRow {
  id: string;
  title: string;
  kind: string;
  starts_at: string;
  app_id: string | null;
  app_ref: string | null;
  event: { id: string; title: string; slug: string } | null;
}

/** Activities an app object can link to, newest first; `kind` narrows to e.g. 'badminton'. */
export async function listLinkableActivities(appId: string, appRef: string, kind?: string): Promise<LinkableActivity[]> {
  let q = supabaseAdmin()
    .from('clc_event_activities')
    .select('id,title,kind,starts_at,app_id,app_ref,event:clc_events(id,title,slug)')
    .order('starts_at', { ascending: false })
    .limit(100);
  if (kind) q = q.eq('kind', kind);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as ActivityRow[])
    .filter((a) => a.event)
    .map((a) => {
      const linked = a.app_id === appId && a.app_ref === appRef;
      return {
        id: a.id,
        title: a.title,
        kind: a.kind,
        startsAt: a.starts_at,
        eventId: a.event!.id,
        eventTitle: a.event!.title,
        eventSlug: a.event!.slug,
        linked,
        taken: !linked && a.app_id !== null,
      };
    });
}

/** The activity linked to this app object, if any. */
export async function linkedActivity(appId: string, appRef: string): Promise<{ id: string; title: string; eventTitle: string; eventSlug: string } | null> {
  const { data, error } = await supabaseAdmin()
    .from('clc_event_activities')
    .select('id,title,event:clc_events(title,slug)')
    .eq('app_id', appId)
    .eq('app_ref', appRef)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  const ev = (data as unknown as { event: { title: string; slug: string } | null }).event;
  return { id: data.id as string, title: data.title as string, eventTitle: ev?.title ?? '', eventSlug: ev?.slug ?? '' };
}

/** Link (or with activityId null, unlink) an app object. One object links to at most one activity. */
export async function linkActivity(activityId: string | null, appId: string, appRef: string): Promise<void> {
  const db = supabaseAdmin();
  const now = new Date().toISOString();
  const un = await db.from('clc_event_activities').update({ app_id: null, app_ref: null, updated_at: now }).eq('app_id', appId).eq('app_ref', appRef);
  if (un.error) throw new Error(un.error.message);
  if (activityId) {
    const { data, error } = await db
      .from('clc_event_activities')
      .update({ app_id: appId, app_ref: appRef, updated_at: now })
      .eq('id', activityId)
      .is('app_id', null)
      .select('id');
    if (error) throw new Error(error.message);
    if (!data?.length) throw new Error('Hoạt động này đã liên kết với nội dung khác.');
  }
  refreshHub();
}

/** Write the short result line ("Vô địch: Team 2") of the linked activity, if there is one. */
export async function writeActivityResult(appId: string, appRef: string, result: string | null): Promise<boolean> {
  const { data, error } = await supabaseAdmin()
    .from('clc_event_activities')
    .update({ result: result ? result.slice(0, 300) : null, updated_at: new Date().toISOString() })
    .eq('app_id', appId)
    .eq('app_ref', appRef)
    .select('id');
  if (error) throw new Error(error.message);
  if (data?.length) refreshHub();
  return !!data?.length;
}

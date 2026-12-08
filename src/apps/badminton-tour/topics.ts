/**
 * Realtime topics of badminton-tour (browser and server). Pings carry only {v: head_seq};
 * clients refetch the public view.
 *   badminton-tour:t:<tournament id>   every screen of a tournament
 */
export const topics = {
  tournament: (id: string) => `badminton-tour:t:${id}`,
};

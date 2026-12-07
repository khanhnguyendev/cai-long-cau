/** Postgres tables of this app (shared CLC database → every table is prefixed with the app id). */
export const T = {
  rooms: 'werewolf_rooms',
  members: 'werewolf_members',
  notes: 'werewolf_notes',
  deadChat: 'werewolf_dead_chat',
} as const;

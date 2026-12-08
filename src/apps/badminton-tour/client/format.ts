'use client';
import type { MatchView, Source, TieView, TournamentState } from '../engine';
import type { MessageKey } from '../i18n/messages';

type T = (key: MessageKey, vars?: Record<string, string | number>) => string;

export const teamName = (s: TournamentState, id: string | null | undefined) => (id ? s.config.teams.find((x) => x.id === id)?.name ?? id : null);
export const stageName = (s: TournamentState, id: string) => s.config.stages.find((x) => x.id === id)?.name ?? id;
export const courtName = (s: TournamentState, id: string | null) => (id ? s.config.meta.courts.find((c) => c.id === id)?.name ?? id : '');

const KO_KEYS: Record<string, MessageKey> = { final: 'ko.final', sf: 'ko.sf', qf: 'ko.qf', third: 'ko.third' };

/** "Lượt 2", "Bán kết 1", "Chung kết Nhất / Nhì" … */
export function tieTitle(s: TournamentState, tie: TieView, t: T): string {
  const stage = s.config.stages.find((x) => x.id === tie.stageId);
  if (stage?.type === 'placement') return tie.label ?? stageName(s, tie.stageId);
  if (stage?.type === 'knockout' && tie.label) {
    const key = KO_KEYS[tie.label];
    const base = key ? t(key) : t('ko.round', { n: tie.label.slice(1) });
    const siblings = Object.values(s.ties).filter((x) => x.stageId === tie.stageId && x.label === tie.label).length;
    return siblings > 1 ? `${base} ${tie.order + 1}` : base;
  }
  const group = stage?.type === 'groups' ? stage.groups.find((g) => g.id === tie.groupId)?.name : null;
  return group ? `${group} · ${t('round', { n: tie.round })}` : t('round', { n: tie.round });
}

/** Who will fill a slot that is not known yet: "Hạng 1 · Vòng loại", "Thắng Bán kết 1" … */
export function sourceLabel(s: TournamentState, src: Source, t: T): string {
  if ('team' in src) return teamName(s, src.team) ?? '';
  if ('stage' in src) {
    if (src.group) {
      const stage = s.config.stages.find((x) => x.id === src.stage);
      const g = stage?.type === 'groups' ? stage.groups.find((x) => x.id === src.group)?.name ?? src.group : src.group;
      const [first, second, nth] = t('source.rankGroup', { group: g.replace(/^(Bảng|Group)\s+/i, ''), rank: src.rank }).split('|');
      return src.rank === 1 ? first : src.rank === 2 ? second : nth;
    }
    // with a single ranked stage, 'Hạng 1' is enough (as on the poster)
    const ranked = s.config.stages.filter((x) => x.type === 'round_robin' || x.type === 'groups').length;
    return ranked > 1 ? t('source.rank', { rank: src.rank, stage: stageName(s, src.stage) }) : t('source.rankOnly', { rank: src.rank });
  }
  const tid = 'winnerOf' in src ? src.winnerOf : src.loserOf;
  const tie = s.ties[tid];
  const name = tie ? tieTitle(s, tie, t) : tid;
  return t('winnerOf' in src ? 'source.winner' : 'source.loser', { tie: name });
}

export const sideName = (s: TournamentState, tie: TieView, side: 'home' | 'away', t: T) =>
  teamName(s, tie[side]) ?? sourceLabel(s, side === 'home' ? tie.homeSource : tie.awaySource, t);

/** "25–20" or "21–15 · 18–21 · 21–19" (completed and current games). */
export function gamesText(m: MatchView): string {
  return m.games.map((g) => `${g.home}–${g.away}`).join(' · ');
}

export function currentGame(m: MatchView) {
  return m.games[m.games.length - 1] ?? { home: 0, away: 0 };
}

export const players = (m: MatchView, side: 'home' | 'away') => m[side]?.players.join(' + ') ?? '';

/** Ties of a team, in play order. */
export function tiesOf(s: TournamentState, team: string): TieView[] {
  return s.order.map((id) => s.ties[id]).filter((x) => x.home === team || x.away === team);
}

/** Whether a tie could still involve the team (its source points at the team's path). */
export function tieInvolves(s: TournamentState, tie: TieView, team: string): boolean {
  return tie.home === team || tie.away === team;
}

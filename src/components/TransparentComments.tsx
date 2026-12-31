import { Crown } from 'lucide-react';
import { LiveComment, VoteEntry } from '../types/okey';

interface TransparentCommentsProps {
  comments: LiveComment[];
  voteEntries: VoteEntry[];
}

export function TransparentComments({
  comments,
  voteEntries,
}: TransparentCommentsProps) {
  const visible = comments.slice(-3);
  const sortedVotes = [...voteEntries].sort((a, b) => b.votes - a.votes);
  const topVotes = sortedVotes[0]?.votes ?? 0;

  return (
    <div
      aria-label="Canlı Oy ve Yorumlar"
      className="relative z-20 w-full flex items-start justify-between gap-2 px-2 -mt-1.5 mb-0 pointer-events-none shrink-0"
    >
      {/* Small left-corner box aligned with comments: live 4-player votes ("En çok oy") */}
      <div
        aria-label="En çok oy"
        className="rounded-lg bg-black/25 backdrop-blur-[2px] border border-amber-300/35 px-1.5 py-0.5 shadow-sm w-[98px] sm:w-[104px] overflow-hidden"
      >
        <p className="text-[7.5px] font-extrabold text-amber-300/90 leading-none mb-0.5 tracking-wide uppercase drop-shadow">
          En çok oy
        </p>
        <div className="flex flex-col gap-[1px]">
          {sortedVotes.slice(0, 4).map((entry, idx) => {
            const isLeader = idx === 0 && topVotes > 0;
            return (
              <div
                key={entry.id}
                className={`flex items-center justify-between gap-1 rounded px-1 py-0 text-[7.5px] sm:text-[8px] leading-tight tabular-nums ${
                  isLeader
                    ? 'bg-amber-400/18 border border-amber-300/55 text-yellow-200 font-extrabold shadow-[0_0_6px_rgba(250,204,21,0.2)]'
                    : idx === 0
                    ? 'text-amber-100 font-bold'
                    : 'text-white/90 font-semibold'
                }`}
              >
                <span className="inline-flex items-center gap-0.5 truncate min-w-0">
                  {isLeader && (
                    <Crown className="w-2 h-2 text-amber-300 fill-amber-400 shrink-0" />
                  )}
                  <span className="truncate max-w-[52px] sm:max-w-[56px] drop-shadow">{entry.name}</span>
                </span>
                <span
                  className={`shrink-0 font-extrabold tabular-nums drop-shadow ${
                    isLeader ? 'text-yellow-200' : 'text-amber-200'
                  }`}
                >
                  {entry.votes}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Small right-corner live comments box */}
      <aside
        aria-label="Canlı Yorumlar"
        className="rounded-lg bg-black/22 backdrop-blur-[2px] border border-amber-300/28 px-2 py-0.5 shadow-sm max-w-[178px] min-w-[140px] overflow-hidden"
      >
        <div className="comments-mask-fade flex flex-col justify-end gap-0.5 max-h-[40px] overflow-hidden">
          {visible.map((comment) => (
            <p
              key={comment.id}
              className="text-[9px] leading-tight text-white truncate drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)] animate-soft-pop"
            >
              <span className="font-extrabold text-amber-200 mr-1">
                {comment.author}
              </span>
              <span className="font-medium text-white/95">{comment.text}</span>
            </p>
          ))}
        </div>
      </aside>
    </div>
  );
}

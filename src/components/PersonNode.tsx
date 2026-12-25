import { memo } from 'react';
import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import type { CardShape, Person } from '../types/family';
import { formatLifespan, getInitials } from '../utils/dates';
import { getPrimaryPhotoUrl } from '../utils/photos';
import { COLOR_TAGS } from '../utils/styles';

export interface PersonNodeData extends Record<string, unknown> {
  person: Person;
  cardShape: CardShape;
  isHighlighted: boolean;
  onSelect: (personId: string) => void;
}

export type PersonFlowNode = Node<PersonNodeData, 'person'>;

function PersonNodeComponent({ data, selected }: NodeProps<PersonFlowNode>) {
  const { person, cardShape, isHighlighted, onSelect } = data;
  const tagStyle = COLOR_TAGS[person.colorTag] ?? COLOR_TAGS.default;
  const lifespan = formatLifespan(person.birthDate, person.deathDate);
  const initials = getInitials(person.fullName);
  const isLiving = !person.deathDate;
  const isClassic = cardShape === 'classic';
  const primaryPhotoUrl = getPrimaryPhotoUrl(person);

  return (
    <div
      onClick={() => onSelect(person.id)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(person.id);
        }
      }}
      className="group relative w-[206px] select-none cursor-pointer"
    >
      {/* Inner Card with overflow-hidden so the top color accent fits rounded corners seamlessly */}
      <div
        className={[
          'w-full overflow-hidden transition-all duration-200',
          'bg-white dark:bg-slate-900/95',
          isClassic ? 'rounded-xl border-2' : 'rounded-2xl border',
          selected || isHighlighted
            ? 'border-emerald-500 dark:border-emerald-400 shadow-lg shadow-emerald-500/15 ring-2 ring-emerald-500/25 -translate-y-0.5'
            : 'border-slate-200/90 dark:border-slate-700/80 shadow-sm group-hover:shadow-md group-hover:border-slate-300 dark:group-hover:border-slate-600',
        ].join(' ')}
      >
        {/* Top Color Accent Bar — flush inside overflow-hidden */}
        <div className={['h-1.5 w-full', tagStyle.accentBar].join(' ')} />

        {/* Compact Centered Vertical Portrait Layout */}
        <div className="flex flex-col items-center px-3 pt-3 pb-3.5 text-center">
          {/* Dominant Large Primary Photo / Initials Placeholder (136x136px) */}
          <div className="relative">
            {primaryPhotoUrl ? (
              <img
                src={primaryPhotoUrl}
                alt={person.fullName}
                className={[
                  'h-[136px] w-[136px] object-cover shadow-xs ring-2 ring-offset-2 ring-offset-white dark:ring-offset-slate-900',
                  isClassic ? 'rounded-xl' : 'rounded-full',
                  tagStyle.ring,
                ].join(' ')}
              />
            ) : (
              <div
                className={[
                  'flex h-[136px] w-[136px] items-center justify-center text-3xl font-semibold tracking-wide shadow-xs ring-2 ring-offset-2 ring-offset-white dark:ring-offset-slate-900',
                  isClassic ? 'rounded-xl font-serif' : 'rounded-full',
                  tagStyle.avatarBg,
                  tagStyle.avatarText,
                  tagStyle.ring,
                ].join(' ')}
              >
                {initials}
              </div>
            )}

            {/* Subtle living/deceased indicator dot */}
            <span
              title={isLiving ? 'Osoba żyjąca' : 'Osoba zmarła'}
              className={[
                'absolute bottom-1 right-1 h-4 w-4 rounded-full border-2 border-white dark:border-slate-900',
                isLiving ? 'bg-emerald-500' : 'bg-slate-400 dark:bg-slate-600',
              ].join(' ')}
            />
          </div>

          {/* Full Name — primary bold element */}
          <h3
            title={person.fullName}
            className={[
              'mt-2.5 line-clamp-2 w-full text-[15px] font-bold leading-snug text-slate-900 dark:text-slate-100',
              isClassic ? 'font-serif tracking-tight' : '',
            ].join(' ')}
          >
            {person.fullName}
          </h3>

          {/* Lifespan years — subtle muted typography */}
          {lifespan && (
            <p className="mt-0.5 text-xs font-medium tracking-wide text-slate-500 dark:text-slate-400">
              {lifespan}
            </p>
          )}
        </div>
      </div>

      {/* Handles positioned on outer relative wrapper so overflow-hidden never clips them.
          Bottom-to-Top orientation: children grow UP from Top (source), parents connect from Bottom (target). */}
      <Handle
        type="source"
        position={Position.Top}
        id="child-source"
        title="Połącz z dzieckiem (przeciągnij w górę)"
        className="!h-3 !w-3 !border-2 !border-white dark:!border-slate-900 !bg-slate-400 group-hover:!bg-emerald-500 !opacity-0 group-hover:!opacity-100 transition-opacity"
      />

      <Handle
        type="target"
        position={Position.Bottom}
        id="parent-target"
        title="Połącz z rodzicem (przeciągnij w dół)"
        className="!h-3 !w-3 !border-2 !border-white dark:!border-slate-900 !bg-slate-400 group-hover:!bg-emerald-500 !opacity-0 group-hover:!opacity-100 transition-opacity"
      />

      <Handle
        type="target"
        position={Position.Left}
        id="partner-left"
        title="Połącz z partnerem (przeciągnij)"
        className="!h-3 !w-3 !border-2 !border-white dark:!border-slate-900 !bg-rose-400 group-hover:!bg-rose-500 !opacity-0 group-hover:!opacity-100 transition-opacity"
      />

      <Handle
        type="source"
        position={Position.Right}
        id="partner-right"
        title="Połącz z partnerem (przeciągnij)"
        className="!h-3 !w-3 !border-2 !border-white dark:!border-slate-900 !bg-rose-400 group-hover:!bg-rose-500 !opacity-0 group-hover:!opacity-100 transition-opacity"
      />
    </div>
  );
}

export const PersonNode = memo(PersonNodeComponent);

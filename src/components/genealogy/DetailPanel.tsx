/**
 * DetailPanel — slide-in sidebar showing full person info.
 *
 * Opens on node click. Shows: name (ru/he/alt), era/role/gender badges,
 * MT chronology, significance, disputed-node callout with BOTH apologetic
 * positions, and biblical reference.
 */

import { memo, useEffect, useRef, useState } from 'react';
import { findFamilyPath } from './semanticGraph';
import type { Person, RuntimeGenealogyRelation } from './types';
import { getLineStyle, ERA_META, ROLE_LABELS } from './theme';

// Only link to points in the published map routes. Match runtime IDs, never
// names (e.g. jacob and jacob_mt represent different people).
const familyPlaces = new Map<string, [string, string, string]>([
  ['terah', ['avraam', 'ur', 'Ур Халдейский · путь семьи Фарры']],
  ['abram', ['avraam', 'hebron', 'Хеврон · Авраам у дубравы Мамре']],
  ['sarah', ['avraam', 'egypt', 'Египет · Аврам и Сара']],
  ['isaac', ['avraam', 'lahairoi', 'Беэр-лахай-рои · Исаак и Ревекка']],
  ['rebekah', ['avraam', 'lahairoi', 'Беэр-лахай-рои · встреча с Исааком']],
  ['jacob', ['avraam', 'harran', 'Харран · путь к Лавану']],
  ['moses', ['ishod', 'sinai', 'Синай · заключение завета']],
  ['aaron', ['ishod', 'aaron_mount', 'Гора Ор · смерть Аарона']],
  ['miriam', ['ishod', 'kadesh_barnea', 'Кадеш · смерть Мариам']],
]);

interface DetailPanelProps {
  initialTarget?: string;
  person: Person | null;
  relations?: RuntimeGenealogyRelation[];
  persons?: Person[];
  covered?: boolean;
  onInspectRelation?: (relation: RuntimeGenealogyRelation, step?: HTMLButtonElement) => void;
  onNavigatePerson?: (personId: string) => void;
  onClose: () => void;
}

function relationshipKindLabel(relation: RuntimeGenealogyRelation, currentId: string) {
  if (relation.kind === 'legal-parent') return currentId === relation.from
    ? 'Юридический родитель'
    : 'Юридический ребёнок';
  if (relation.kind === 'spouse') return 'Супруги';
  if (relation.role === 'mother') return currentId === relation.from ? 'Мать' : 'Ребёнок';
  if (relation.role === 'father') return currentId === relation.from ? 'Отец' : 'Ребёнок';
  return 'Родственная связь';
}

function relationshipEvidenceLabel(relation: RuntimeGenealogyRelation) {
  if (relation.evidence.refsStatus === 'relation-level-review-pending') return 'ссылки проверяются';
  if (relation.evidence.directScripture === true) return 'прямой текст';
  if (relation.evidence.directScripture === false) return 'интерпретация';
  return 'редакторская связь';
}

function hasPendingParentEvidence(
  relations: RuntimeGenealogyRelation[],
  parentId: string,
  childId: string,
  role: 'father' | 'mother',
) {
  const relation = relations.find(candidate =>
    candidate.kind === 'parent' &&
    candidate.role === role &&
    candidate.from === parentId &&
    candidate.to === childId);
  return relation?.evidence.refsStatus === 'relation-level-review-pending';
}

function compareText(left: string, right: string) {
  return left < right ? -1 : left > right ? 1 : 0;
}

function FamilyPath({ origin, people, relations, inspect, initialTarget }: {
  initialTarget?: string;
  origin: Person;
  people: Map<string, Person>;
  relations: RuntimeGenealogyRelation[];
  inspect: (relation: RuntimeGenealogyRelation, step: HTMLButtonElement) => void;
}) {
  const [target, setTarget] = useState(initialTarget ?? '');
  const steps = findFamilyPath(relations, origin.id, target);
  // A path may go up to a shared ancestor and back down. Keep the order
  // of the walk while the arrow always points from parent to child.
  const walk = [origin.id];
  for (const edge of steps) walk.push(edge.from === walk.at(-1) ? edge.to : edge.from);
  const names = new Set<string>();
  const duplicates = new Set<string>();
  for (const person of people.values()) {
    if (names.has(person.name.ru)) duplicates.add(person.name.ru);
    names.add(person.name.ru);
  }
  const label = (person: Person) => duplicates.has(person.name.ru) && person.ref
    ? person.name.ru + ' · ' + person.ref.split(';')[0] : person.name.ru;
  const options = [...people.values()].filter(p => p.id !== origin.id)
    .sort((a, b) => label(a).localeCompare(label(b), 'ru'));
  const name = (id: string) => {
    const item = people.get(id);
    return item ? label(item) : 'Имя не указано';
  };
  return (
    <>
      <label>
        {label(origin)} и…
        <select value={target} onChange={event => setTarget(event.currentTarget.value)}
          aria-label="С кем проследить связь">
          <option value="">Выберите человека</option>
          {options.map(p => <option key={p.id} value={p.id}>{label(p)}</option>)}
        </select>
      </label>
      {target && <p role="status">{steps.length
        ? `Один из кратчайших путей. Связей — ${steps.length}. Выберите шаг, чтобы увидеть основание.`
        : 'В опубликованных данных путь пока не найден.'}</p>}
      {steps.length > 0 && (
        <ol role="list" aria-label="Путь родства">
          {steps.map((edge, index) => {
            const reverse = edge.from !== walk[index];
            const arrow = edge.kind === 'spouse' ? 'и' : reverse ? '←' : '→';
            const reference = edge.evidence.refsStatus === 'editorially-reviewed' ? edge.evidence.refs[0] : null;
            const type = edge.kind === 'legal-parent' ? 'Юридическая связь' :
              edge.kind === 'spouse' ? 'Супруги' :
              edge.evidence.confidence === 'certain-textual-genealogy' ? 'По родословной' :
              edge.role === 'mother' ? 'Мать' :
              edge.role === 'father' ? 'Отец' : 'Родитель';
            return (
              <li key={edge.id}>
                <button type="button" onClick={event => inspect(edge, event.currentTarget)}
                  aria-label={reverse && edge.kind !== 'spouse'
                    ? [name(walk[index]) + ' ← ' + name(walk[index + 1]), type + ' — ' + name(edge.from),
                      relationshipEvidenceLabel(edge), edge.evidence.confidence === 'disputed' && 'спорная связь',
                      reference].filter(Boolean).join('. ') : undefined}
                  data-path-kind={edge.kind} data-path-direction={edge.kind === 'spouse' ? 'pair' : reverse ? 'up' : 'down'}>
                  <strong>{name(walk[index])} {arrow} {name(walk[index + 1])}</strong>
                  <span>{type} · {relationshipEvidenceLabel(edge)}
                    {edge.evidence.confidence === 'disputed' && ' · спорная связь'}
                  </span>
                  {reference && <small>{reference}</small>}
                </button>
              </li>
            );
          })}
        </ol>
      )}
    </>
  );
}

function DetailPanelComponent({ person, covered, initialTarget, relations = [], persons = [], onInspectRelation, onNavigatePerson, onClose }: DetailPanelProps) {
  const panel = useRef<HTMLElement | null>(null);
  const [exploring, setExploring] = useState<string | null>(null);
  useEffect(() => {
    if (!person || !panel.current) return;
    panel.current.scrollTop = 0;
    const btn = panel.current.querySelector<HTMLButtonElement>('button');
    const rect = (btn ?? panel.current).getBoundingClientRect();
    if (rect.top < 0 || rect.bottom > window.innerHeight) {
      panel.current.scrollIntoView({ block: 'nearest' });
    }
    btn?.focus({ preventScroll: true });
  }, [person?.id]);
  if (!person) return null;

  const place = familyPlaces.get(person.id);
  const ls = getLineStyle(person.lineage);
  const era = person.era ? ERA_META[person.era] : null;
  const chron = person.chronology?.mt;
  const roleLabel = person.role ? ROLE_LABELS[person.role] : undefined;
  const personById = new Map(persons.map(item => [item.id, item]));
  const personRelations = relations
    .filter(relation => relation.from === person.id || relation.to === person.id)
    .sort((a, b) =>
      compareText(a.kind, b.kind) ||
      compareText(a.role ?? '', b.role ?? '') ||
      compareText(a.from === person.id ? a.to : a.from, b.from === person.id ? b.to : b.from)
    );

  const familyGroups = [
    {
      id: 'parents',
      label: 'Родители',
      members: [
        person.father ? {
          id: person.father,
          relation: 'Отец',
          evidence: hasPendingParentEvidence(personRelations, person.father, person.id, 'father')
            ? 'ссылки проверяются'
            : null,
        } : null,
        person.mother ? {
          id: person.mother,
          relation: 'Мать',
          evidence: hasPendingParentEvidence(personRelations, person.mother, person.id, 'mother')
            ? 'ссылки проверяются'
            : null,
        } : null,
      ].filter((member): member is { id: string; relation: string; evidence: string | null } => Boolean(member)),
    },
    {
      id: 'spouses',
      label: 'Супруги',
      members: [...(person.spouse ?? [])]
        .sort(compareText)
        .map(id => {
          // A spouse can be materialized by reciprocal authority alone, before
          // any relation-level review. The "Связи" section below labels that,
          // but this group used to present the pair as an ordinary marriage.
          const relation = personRelations.find(candidate => candidate.kind === 'spouse'
            && ((candidate.from === person.id && candidate.to === id)
              || (candidate.to === person.id && candidate.from === id)));
          const pending = relation?.evidence.refsStatus === 'relation-level-review-pending';
          return { id, relation: 'Супруги', evidence: pending ? 'ссылки проверяются' : null };
        }),
    },
    {
      id: 'children',
      label: 'Дети',
      members: [...(person.children ?? [])]
        .sort(compareText)
        .map(id => {
          const gender = personById.get(id)?.gender;
          return {
            id,
            relation: gender === 'f' ? 'Дочь' : gender === 'm' ? 'Сын' : 'Ребёнок',
          };
        }),
    },
  ].map(group => ({
    ...group,
    members: group.members
      .map(member => ({ ...member, person: personById.get(member.id) }))
      .filter((member): member is { id: string; relation: string; evidence?: string | null; person: Person } => Boolean(member.person)),
  })).filter(group => group.members.length > 0);

  const pathExplorer = onInspectRelation && persons.length > 1 && (
    <details key={person.id} className="genealogy-path" data-genealogy-path
      open={Boolean(initialTarget)}
      onToggle={event => setExploring(event.currentTarget.open ? person.id : null)}>
      <summary>Как связаны два человека?</summary>
      {(initialTarget || exploring === person.id) && (
        <FamilyPath origin={person} people={personById} relations={relations}
          inspect={onInspectRelation} initialTarget={initialTarget} />
      )}
    </details>
  );

  return (
    <aside
      ref={panel}
      hidden={covered}
      className="genealogy-details"
      data-genealogy-details
      role="complementary"
      aria-label={`Детали: ${person.name.ru}`}
      style={{
        zIndex: 50,
        background: 'var(--genealogy-detail-bg)',
        backdropFilter: 'blur(20px)',
        borderLeft: `1px solid ${ls.border}40`,
        boxShadow: '-8px 0 40px rgba(0,0,0,0.5)',
        overflowY: 'auto', padding: '0 22px 20px', scrollPaddingTop: '80px',
        fontFamily: '"Lora", Georgia, serif',
        animation: 'var(--genealogy-panel-animation, genealogy-fade-in .2s ease-out)',
      }}
    >
      <div className="genealogy-person-heading">
        <button
          onClick={onClose}
          aria-label="Закрыть панель"
          style={{
            position: 'absolute', top: '8px', right: '14px',
            background: 'var(--genealogy-soft-surface)', border: `1px solid ${ls.border}30`,
            borderRadius: '8px', color: 'var(--genealogy-muted)', fontSize: '18px',
            cursor: 'pointer', width: '44px', height: '44px',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}
        >×</button>

        {/* Name */}
        <div style={{ fontSize: '22px', fontWeight: 700, color: 'var(--genealogy-text)', lineHeight: 1.2, paddingRight: '52px' }}>
          {person.name.ru}
        </div>
      </div>
      {person.name.he && (
        <div style={{ fontSize: '18px', color: 'var(--genealogy-gold)', direction: 'rtl', marginTop: '2px' }}>
          {person.name.he}
        </div>
      )}
      {person.name.greek && (
        <div style={{ fontSize: '18px', color: 'var(--genealogy-gold)', direction: 'ltr', marginTop: '2px' }}>
          {person.name.greek}
        </div>
      )}
      {person.name.altName && (
        <div style={{ color: 'var(--genealogy-muted)', fontSize: '13px', marginTop: '3px' }}>
          также: {person.name.altName}
        </div>
      )}

      {initialTarget && pathExplorer}

      {/* Badges */}
      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '10px' }}>
        {era && (
          <span style={{
            fontSize: '10px', padding: '3px 9px', borderRadius: '999px',
            background: `${era.color}25`, color: 'var(--genealogy-text)', border: `1px solid ${era.color}55`,
          }}>{era.label}</span>
        )}
        {roleLabel && (
          <span style={{
            fontSize: '10px', padding: '3px 9px', borderRadius: '999px',
            background: `${ls.border}18`, color: 'var(--genealogy-text)', border: `1px solid ${ls.border}30`,
          }}>{roleLabel}</span>
        )}
        {person.gender === 'f' && (
          <span style={{
            fontSize: '10px', padding: '3px 9px', borderRadius: '999px',
            background: 'var(--genealogy-female-bg)', color: 'var(--genealogy-female-text)', border: '1px solid var(--genealogy-female-border)',
          }}>Женщина</span>
        )}
      </div>

      {/* Chronology */}
      {chron && (
        <div style={{
          marginTop: '14px', padding: '12px 14px',
          background: 'rgba(212,168,87,0.05)', borderRadius: '10px',
          border: `1px solid ${ls.border}20`,
        }}>
          <div style={{ fontSize: '10px', textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--genealogy-muted)', marginBottom: '6px' }}>
            Хронология (MT)
          </div>
          {chron.ageAtSon != null && <div style={{ color: 'var(--genealogy-muted)', fontSize: '13px', marginBottom: '3px' }}>Сын родился в <b style={{ color: 'var(--genealogy-text)' }}>{chron.ageAtSon}</b> лет</div>}
          {chron.lifespan != null && <div style={{ color: 'var(--genealogy-muted)', fontSize: '13px', marginBottom: '3px' }}>Прожил <b style={{ color: 'var(--genealogy-text)' }}>{chron.lifespan}</b> лет</div>}
          {chron.birthAM != null && <div style={{ color: 'var(--genealogy-muted)', fontSize: '13px' }}>Рождение: <b style={{ color: 'var(--genealogy-text)' }}>AM {chron.birthAM}</b></div>}
          {chron.deathAM != null && <div style={{ color: 'var(--genealogy-muted)', fontSize: '13px' }}>Смерть: <b style={{ color: 'var(--genealogy-text)' }}>AM {chron.deathAM}</b></div>}
        </div>
      )}

      {/* Disputed callout */}
      {person.disputed && (
        <div style={{
          marginTop: '14px', padding: '12px 14px', borderRadius: '10px',
          background: 'rgba(192,57,43,0.08)', border: '1px solid rgba(192,57,43,0.25)',
        }}>
          <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--genealogy-disputed-text)', marginBottom: '8px' }}>
            ⚠ Спорное место ({({ textual: 'текстология', genealogical: 'родственные связи', theological: 'толкование' })[person.disputed.level]})
          </div>
          {person.disputed.positions.map((pos, i) => (
            <div key={i} style={{ marginBottom: '8px' }}>
              <div style={{ color: 'var(--genealogy-section-text)', fontSize: '12.5px', lineHeight: 1.4 }}>• {pos.view}</div>
              <div style={{ color: 'var(--genealogy-muted)', fontSize: '10.5px', marginTop: '1px' }}>{pos.proponents}</div>
            </div>
          ))}
        </div>
      )}

      {!initialTarget && pathExplorer}

      {familyGroups.length > 0 && (
        <section className="genealogy-family" aria-labelledby="genealogy-family-title">
          <div id="genealogy-family-title" className="genealogy-family__title">Семья</div>
          <div className="genealogy-family__groups">
            {familyGroups.map(group => (
              <div key={group.id} className="genealogy-family__group">
                <div className="genealogy-family__group-label">{group.label}</div>
                <div className="genealogy-family__list">
                  {group.members.map(member => (
                    <button
                      key={member.id}
                      type="button"
                      className="genealogy-family-person"
                      onClick={() => onNavigatePerson?.(member.id)}
                      aria-label={`${member.person.name.ru} ${member.relation}${member.evidence ? ` · ${member.evidence}` : ''} — открыть человека`}
                    >
                      <span>{member.person.name.ru}</span>{' '}
                      <small>{member.relation}{member.evidence ? ` · ${member.evidence}` : ''}</small>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {place && (
        <a className="genealogy-family-map" data-genealogy-map={person.id}
          href={`/karty/${place[0]}/?place=${place[1]}`} target="_blank" rel="noopener">
          <span>{place[2]}</span>
          <small>Открыть на карте в новой вкладке ↗</small>
        </a>
      )}

      {/* Significance */}
      {person.significance && (
        <div style={{ marginTop: '14px' }}>
          <div style={{ fontSize: '10px', textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--genealogy-muted)', marginBottom: '6px' }}>Значение</div>
          <p style={{ color: 'var(--genealogy-section-text)', fontSize: '13.5px', lineHeight: 1.55, margin: 0 }}>{person.significance}</p>
        </div>
      )}

      {personRelations.length > 0 && (
        <section className="genealogy-person-relations" aria-labelledby="genealogy-person-relations-title">
          <div id="genealogy-person-relations-title" className="genealogy-person-relations__title">Связи</div>
          <div className="genealogy-person-relations__list">
            {personRelations.map(relation => {
              const peerId = relation.from === person.id ? relation.to : relation.from;
              const peerName = personById.get(peerId)?.name.ru ?? peerId;
              // GBS-GENEALOGY-RELATION-LABEL-DIRECTION: короткая роль
              // описывает ВЫБРАННОГО человека («Ребёнок» у Каина), но раньше
              // печаталась рядом с именем соседа — читалось как роль соседа.
              // Явное направление «субъект → объект» снимает неоднозначность
              // и согласует карточку с инспектором (там уже from → to).
              const fromName = personById.get(relation.from)?.name.ru ?? relation.from;
              const toName = personById.get(relation.to)?.name.ru ?? relation.to;
              const direction = `${fromName} → ${toName}`;
              const kindLabel = relationshipKindLabel(relation, person.id);
              const evidenceLabel = relationshipEvidenceLabel(relation);
              return (
                <button
                  key={relation.id}
                  type="button"
                  className="genealogy-person-relation"
                  data-relation-direction={direction}
                  onClick={() => onInspectRelation?.(relation)}
                  aria-label={`${kindLabel} ${direction} ${evidenceLabel} — Открыть основание связи: ${person.name.ru} — ${peerName}`}
                >
                  <span className="genealogy-person-relation__main">
                    <strong>{kindLabel}</strong>{' '}
                    <span>{direction}</span>
                  </span>{' '}
                  <span className="genealogy-person-relation__status">
                    {evidenceLabel}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Biblical reference */}
      {person.ref && (
        <div style={{ marginTop: '14px' }}>
          <div style={{ fontSize: '10px', textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--genealogy-muted)', marginBottom: '4px' }}>Писание</div>
          <div style={{ color: 'var(--genealogy-gold)', fontSize: '13px', fontFamily: 'monospace' }}>{person.ref}</div>
        </div>
      )}
    </aside>
  );
}

export const DetailPanel = memo(DetailPanelComponent);

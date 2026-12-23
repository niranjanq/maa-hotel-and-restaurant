import { ChefHat, Clock, Sparkles, Star, Sun, Sunrise, Sunset, Users, Utensils, Waves } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { TeamMember } from '@/lib/qr-types';
import { restaurantInfo } from '@/lib/restaurant-info';

type DayPhaseKey = 'morning' | 'midday' | 'evening';
type CrewFilter = 'ALL' | 'CHEF' | 'STAFF';

const DAY_PHASES: ReadonlyArray<{
  key: DayPhaseKey;
  time: string;
  label: string;
  title: string;
  dropCap: string;
  body: string;
  highlights: ReadonlyArray<{ label: string; value: string }>;
  icon: typeof Sunrise;
}> = [
  {
    key: 'morning',
    time: '9 AM',
    label: 'Morning Tide',
    title: 'Fresh catch off the Chandipur shore & slow-simmered spices',
    dropCap: 'E',
    body: 'very morning begins as the Bay of Bengal tide pulls back along Chandipur beach. Our kitchen fires up early—sorting fresh coastal fish, prawns, and crab alongside crisp vegetables and hand-roasted whole spices.',
    highlights: [
      { label: 'Doors Open', value: '9:00 AM Daily' },
      { label: 'Market Pick', value: 'Local Coastal Catch' },
      { label: 'Prep Style', value: 'Hand-Roasted Spices' },
    ],
    icon: Sunrise,
  },
  {
    key: 'midday',
    time: '1 PM',
    label: 'Midday Hearth',
    title: 'Steaming Odia thalis & clay-pot handis for families and travellers',
    dropCap: 'B',
    body: 'y midday, the dining room fills with coastal breeze, families returning from the shore, and regulars craving homestyle Odia thalis, aromatic Chicken Biryani, and rich Mutton Handi cooked unhurriedly over gentle heat.',
    highlights: [
      { label: 'Signature', value: 'Veg & Seafood Thalis' },
      { label: 'Slow Cook', value: 'Matka & Brass Handi' },
      { label: 'Value', value: 'Pocket-Friendly Meals' },
    ],
    icon: Sun,
  },
  {
    key: 'evening',
    time: '7 PM',
    label: 'Evening Breeze',
    title: 'Charred tandoor grills, sizzling woks & unhurried coastal dinners',
    dropCap: 'A',
    body: 's evening settles over Srikona, the tandoor glows and our woks come alive. Guests gather for smoky Chicken Tikka, crispy starters, coastal curries, and warm hospitality until late night.',
    highlights: [
      { label: 'Tandoor', value: 'Charcoal-Grilled Skewers' },
      { label: 'Wok', value: 'Crispy Coastal Starters' },
      { label: 'Last Order', value: '11 PM (10:30 PM Wed)' },
    ],
    icon: Sunset,
  },
];

function PortraitArch({
  member,
  variant = 'crew',
}: {
  member: TeamMember;
  variant?: 'owner' | 'crew';
}) {
  const isOwner = variant === 'owner';
  return (
    <div
      className={`maa-portrait-arch ${isOwner ? 'maa-portrait-arch--owner' : ''}`}
      style={
        member.blur_placeholder && !member.image_url
          ? { backgroundImage: `url(${member.blur_placeholder})`, backgroundSize: 'cover' }
          : undefined
      }
    >
      {member.image_url ? (
        <img
          src={member.image_url}
          alt={`${member.name} — ${member.role_title}`}
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover object-top"
          style={
            member.blur_placeholder
              ? {
                  backgroundImage: `url(${member.blur_placeholder})`,
                  backgroundSize: 'cover',
                  backgroundPosition: 'center',
                }
              : undefined
          }
        />
      ) : (
        <div className="maa-portrait-placeholder">
          <div className="maa-portrait-crest">
            {isOwner ? <Sparkles size={26} /> : <ChefHat size={24} />}
          </div>
          <span className="maa-portrait-monogram">
            {member.name
              .split(' ')
              .map(part => part[0])
              .filter(Boolean)
              .slice(0, 2)
              .join('')
              .toUpperCase()}
          </span>
          <small className="text-[11px] uppercase tracking-[0.16em] text-[#6d7c76]">
            {isOwner ? 'Host Portrait' : 'Culinary Crew'}
          </small>
        </div>
      )}
    </div>
  );
}

export function AboutUsSection() {
  const [activePhase, setActivePhase] = useState<DayPhaseKey>('morning');
  const [crewFilter, setCrewFilter] = useState<CrewFilter>('ALL');
  const [team, setTeam] = useState<TeamMember[]>([]);
  const [loadingTeam, setLoadingTeam] = useState(true);
  const [crewRevealed, setCrewRevealed] = useState(false);
  const crewGridRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/team')
      .then(res => (res.ok ? res.json() : { members: [] }))
      .then((data: { members?: TeamMember[] }) => {
        if (active && Array.isArray(data.members)) {
          setTeam(data.members);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingTeam(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const el = crewGridRef.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') {
      setCrewRevealed(true);
      return;
    }
    const observer = new IntersectionObserver(
      entries => {
        if (entries.some(e => e.isIntersecting)) {
          setCrewRevealed(true);
          observer.disconnect();
        }
      },
      { threshold: 0.08 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [loadingTeam, team.length]);

  const owner = team.find(m => m.group_type === 'OWNER') ?? null;
  const crewAll = team.filter(m => m.group_type !== 'OWNER');
  const chefCount = crewAll.filter(m => m.group_type === 'CHEF').length;
  const staffCount = crewAll.filter(m => m.group_type === 'STAFF').length;
  const visibleCrew =
    crewFilter === 'ALL' ? crewAll : crewAll.filter(m => m.group_type === crewFilter);

  const phase = DAY_PHASES.find(p => p.key === activePhase) ?? DAY_PHASES[0]!;

  return (
    <section
      id="about"
      aria-labelledby="about-heading"
      className="scroll-mt-24 sm:scroll-mt-28 mx-auto max-w-6xl px-4 sm:px-6 py-12 sm:py-16 space-y-12 sm:space-y-16 overflow-x-clip"
    >
      {/* Gold Calligraphic Flourish Divider */}
      <div className="flex items-center justify-center gap-4" aria-hidden="true">
        <span className="h-px w-20 sm:w-32 bg-gradient-to-r from-transparent to-[#B3925C]/65" />
        <svg width="56" height="20" viewBox="0 0 56 20" fill="none">
          <path
            d="M2 10C10 10 14 4 21 4C26 4 28 8 24 11C21 13.5 16 11.5 17 8.5C18 6 22 6 24 8.5C27 12 34 15 44 10C48 8 51 9 54 10"
            stroke="#B3925C"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <path
            d="M36 10C40 10 43 14 47 14C50 14 51 11.5 49 10"
            stroke="#B3925C"
            strokeWidth="1.2"
            strokeLinecap="round"
          />
        </svg>
        <span className="h-px w-20 sm:w-32 bg-gradient-to-l from-transparent to-[#B3925C]/65" />
      </div>

      {/* 1. Editorial Heirloom Header */}
      <div className="text-center max-w-3xl mx-auto space-y-4">
        <div className="inline-flex items-center gap-2 maa-recessed-sand px-4 py-1.5 rounded-full text-[11px] font-semibold uppercase tracking-[0.2em] text-[#8B6A37]">
          <Waves size={13} className="text-[#056B56]" />
          <span>Our Heritage · Chandipur, Odisha</span>
        </div>

        <h2
          id="about-heading"
          className="font-serif text-3xl sm:text-5xl leading-[1.1] font-medium text-[#10231C] tracking-tight"
        >
          Rooted in Chandipur, Served with Warmth
        </h2>

        <p className="text-base sm:text-lg text-[#52645E] leading-relaxed max-w-2xl mx-auto">
          Steps from the vanishing tides of Chandipur, {restaurantInfo.name} brings together honest
          Odia home-style cooking, fresh coastal seafood, and unhurried family hospitality.
        </p>
      </div>

      {/* 2. Interactive Day-to-Night Drop-Cap Story Card */}
      <div className="space-y-5">
        <div className="w-full max-w-xl mx-auto">
          <div className="maa-cat-track justify-start sm:justify-center">
            {DAY_PHASES.map(item => {
              const Icon = item.icon;
              const isActive = item.key === activePhase;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setActivePhase(item.key)}
                  className={`maa-cat-pill maa-cat-pill--slow maa-glaze-sheen min-h-[44px] ${
                    isActive ? 'active' : ''
                  }`}
                >
                  <Icon size={16} />
                  <span>{item.time}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                      isActive ? 'bg-white/20 text-white' : 'bg-[#ede5d7]/85 text-[#52645e]'
                    }`}
                  >
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="maa-card-lg p-6 sm:p-10">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-5 border-b border-[#B3925C]/25">
            <div className="flex items-center gap-2.5 text-xs font-semibold uppercase tracking-[0.16em] text-[#056B56]">
              <Clock size={15} />
              <span>
                {phase.time} · {phase.label}
              </span>
            </div>
            <span className="text-xs text-[#7D6640] font-medium">{restaurantInfo.address}</span>
          </div>

          <div className="mt-6 space-y-6">
            <div className="space-y-4">
              <h3 className="font-serif text-2xl sm:text-3xl font-medium text-[#10231C] leading-snug">
                {phase.title}
              </h3>
              <p className="text-[15px] sm:text-base leading-relaxed text-[#384A44]">
                <span className="maa-dropcap" aria-hidden="true">
                  {phase.dropCap}
                </span>
                {phase.body}
              </p>
            </div>

            {/* 3 Recessed Highlights */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-2">
              {phase.highlights.map(hl => (
                <div key={hl.label} className="maa-recessed p-4 rounded-2xl">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#7D6640]">
                    {hl.label}
                  </p>
                  <p className="mt-1 font-serif text-lg font-medium text-[#10231C]">{hl.value}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* 3. Owner's Table Spotlight */}
      <div className="maa-card-lg p-6 sm:p-10">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
          <div className="md:col-span-5 flex justify-center">
            <div className="w-full max-w-[260px] sm:max-w-[300px]">
              {owner ? (
                <PortraitArch member={owner} variant="owner" />
              ) : (
                <PortraitArch
                  variant="owner"
                  member={{
                    id: 'owner-placeholder',
                    name: 'MAA Host',
                    role_title: 'Owner & Host',
                    group_type: 'OWNER',
                    bio_or_specialty: '',
                    image_url: null,
                    storage_key: '',
                    blur_placeholder: '',
                    sort_order: 0,
                    is_visible: true,
                    created_at: '',
                  }}
                />
              )}
            </div>
          </div>

          <div className="md:col-span-7 space-y-5">
            <div className="inline-flex items-center gap-2 maa-recessed-sand px-3.5 py-1.5 rounded-full text-xs font-semibold uppercase tracking-[0.15em] text-[#8B6A37]">
              <span>{owner?.role_title || 'Owner & Host'}</span>
            </div>

            <h3 className="font-serif text-3xl sm:text-4xl font-medium text-[#10231C]">
              {owner?.name && owner.name !== 'Owner Name'
                ? owner.name
                : 'From Our Family Table to Yours'}
            </h3>

            <div className="maa-gold-ornament" aria-hidden="true">
              <span className="maa-gold-ornament-line" />
              <Sparkles size={14} className="text-[#B3925C]" />
              <span className="maa-gold-ornament-line" />
            </div>

            <p className="text-[15px] sm:text-base leading-relaxed text-[#384A44]">
              {owner?.bio_or_specialty ||
                'Welcome to MAA Hotel and Restaurant. Whether you are visiting Chandipur for the sea breeze or stopping by with family for lunch, every plate leaves our kitchen with the care and generosity of an Odia home.'}
            </p>

            {/* 3 Mini Recessed Stat Cards */}
            <div className="grid grid-cols-3 gap-2.5 sm:gap-3.5">
              <div className="maa-recessed p-3 rounded-2xl text-center">
                <p className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-[#7D6640]">
                  Location
                </p>
                <p className="mt-0.5 font-serif text-sm sm:text-base font-medium text-[#10231C]">
                  Chandipur
                </p>
              </div>
              <div className="maa-recessed p-3 rounded-2xl text-center">
                <p className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-[#7D6640]">
                  Menu
                </p>
                <p className="mt-0.5 font-serif text-sm sm:text-base font-medium text-[#10231C]">
                  145 Dishes
                </p>
              </div>
              <div className="maa-recessed-mint p-3 rounded-2xl text-center">
                <p className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-[#056B56]">
                  Google
                </p>
                <p className="mt-0.5 font-serif text-sm sm:text-base font-medium text-[#10231C] inline-flex items-center justify-center gap-1">
                  <span>{restaurantInfo.rating}</span>
                  <Star size={12} className="fill-[#B3925C] text-[#B3925C]" />
                </p>
              </div>
            </div>

            <div className="pt-1">
              <p className="maa-owner-signature">
                {owner?.name && owner.name !== 'Owner Name'
                  ? owner.name
                  : 'With Warmth, MAA Family'}
              </p>
              <p className="text-xs uppercase tracking-[0.18em] text-[#6A7B75] mt-1">
                {restaurantInfo.name} · Chandipur
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* 4. Filterable Chefs & Staff Grid */}
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-[#056B56]">
              <Users size={14} />
              <span>The Hands Behind Every Plate</span>
            </div>
            <h3 className="mt-1.5 font-serif text-3xl sm:text-4xl font-medium text-[#10231C]">
              Meet Our Chefs &amp; Dining Crew
            </h3>
          </div>

          <div className="maa-cat-track !px-0 !py-2">
            <button
              type="button"
              onClick={() => setCrewFilter('ALL')}
              className={`maa-cat-pill maa-cat-pill--slow maa-glaze-sheen min-h-[44px] ${
                crewFilter === 'ALL' ? 'active' : ''
              }`}
            >
              <span>All Crew</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                  crewFilter === 'ALL'
                    ? 'bg-white/20 text-white'
                    : 'bg-[#ede5d7]/85 text-[#52645e]'
                }`}
              >
                {crewAll.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setCrewFilter('CHEF')}
              className={`maa-cat-pill maa-cat-pill--slow maa-glaze-sheen min-h-[44px] ${
                crewFilter === 'CHEF' ? 'active' : ''
              }`}
            >
              <ChefHat size={15} />
              <span>Chefs &amp; Kitchen</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                  crewFilter === 'CHEF'
                    ? 'bg-white/20 text-white'
                    : 'bg-[#ede5d7]/85 text-[#52645e]'
                }`}
              >
                {chefCount}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setCrewFilter('STAFF')}
              className={`maa-cat-pill maa-cat-pill--slow maa-glaze-sheen min-h-[44px] ${
                crewFilter === 'STAFF' ? 'active' : ''
              }`}
            >
              <Utensils size={15} />
              <span>Hospitality &amp; Floor</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                  crewFilter === 'STAFF'
                    ? 'bg-white/20 text-white'
                    : 'bg-[#ede5d7]/85 text-[#52645e]'
                }`}
              >
                {staffCount}
              </span>
            </button>
          </div>
        </div>

        <div ref={crewGridRef} className="overflow-visible">
          {loadingTeam ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {[0, 1, 2].map(i => (
                <div key={i} className="maa-card-md p-5 animate-pulse space-y-4">
                  <div className="mx-auto w-full max-w-[240px] sm:max-w-none aspect-[4/5] rounded-t-full rounded-b-2xl bg-[#efe8dc]" />
                  <div className="h-5 w-2/3 rounded bg-[#efe8dc]" />
                  <div className="h-4 w-full rounded bg-[#f5efe3]" />
                </div>
              ))}
            </div>
          ) : visibleCrew.length === 0 ? (
            <div className="maa-card-md p-8 text-center text-[#52645E]">
              No team members in this category yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 overflow-visible">
              {visibleCrew.map((member, idx) => (
                <article
                  key={member.id}
                  style={{ transitionDelay: crewRevealed ? `${Math.min(idx * 45, 360)}ms` : '0ms' }}
                  className={`maa-card-md maa-cascade-tile p-5 flex flex-col gap-4 ${
                    crewRevealed ? 'is-revealed' : ''
                  }`}
                >
                  <div className="mx-auto w-full max-w-[240px] sm:max-w-none">
                    <PortraitArch member={member} variant="crew" />
                  </div>
                  <div className="space-y-2">
                    <span className="inline-block maa-recessed-sand px-3 py-1 rounded-full text-[11px] font-semibold uppercase tracking-[0.12em] text-[#8B6A37]">
                      {member.role_title}
                    </span>
                    <h4 className="font-serif text-xl font-medium text-[#10231C]">{member.name}</h4>
                    {member.bio_or_specialty && (
                      <p className="text-sm text-[#52645E] leading-relaxed">
                        {member.bio_or_specialty}
                      </p>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

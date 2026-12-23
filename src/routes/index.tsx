import { createFileRoute, Link, useHydrated } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';
import { queryOptions, useMutation, useSuspenseQuery } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, BookOpen, Fish, Globe2, Minus, Plus, QrCode, Search, ShoppingBag, Sun, Utensils, Waves, X } from 'lucide-react';
import { z } from 'zod';
import { CustomModal } from '@/components/custom-modal';
import { GoogleReviewsMarquee } from '@/components/google-reviews-marquee';
import { LocationSection } from '@/components/location-section';
import { CookingPulseLottie, OrderSuccessLottie } from '@/components/lottie-animations';
import { OpeningHoursCard } from '@/components/opening-hours-card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cartTotal, changeQuantity, copy, itemDescription, itemName, itemPhoto, money, sampleMenu, type Language, type MenuItem } from '@/lib/restaurant';
import { getMenu, placeOrder } from '@/lib/restaurant.functions';
import { useRestaurantSession } from '@/components/restaurant-session';
import { ActiveTableProfilePanel, useActiveTableProfile } from '@/components/active-table-profile';
import { saveStoredTableProfile } from '@/lib/table-profile-storage';
import video from '@/assets/coastal-welcome.mp4.asset.json';
import poster from '@/assets/coastal-welcome.jpg.asset.json';
import thali from '@/assets/odia-thali.png.asset.json';
const menuQuery = queryOptions({ queryKey: ['menu'], queryFn: () => getMenu(), staleTime: 15000 });
export const Route = createFileRoute('/')({
 validateSearch: z.object({ lang: z.string().optional(), category: z.string().optional(), table: z.number().optional() }),
 loader: ({ context }) => context.queryClient.ensureQueryData(menuQuery),
 head: () => ({ meta: [{ title: 'Maa Hotel & Restaurant | Odia Soul, Ocean Breeze' }, { name: 'description', content: 'Discover comforting Odia flavours and fresh coastal favourites at Maa Hotel and Restaurant. Browse the menu and order at your table.' }, { property: 'og:title', content: 'Maa Hotel & Restaurant | Odia Soul, Ocean Breeze' }, { property: 'og:description', content: 'Good food. Great tides. A warm Odia seaside dining experience.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' }] }),
 component: Restaurant,
 errorComponent: ({ reset }) => <main className="service-message"><Waves size={40}/><h1>Our menu is taking a little longer.</h1><p>Please try refreshing, or ask our team for a menu.</p><button className="primary-button" onClick={() => { window.location.reload(); reset(); }}>Refresh menu</button></main>,
 notFoundComponent: () => <main className="service-message"><h1>Menu not found</h1><Link to="/">Back to Maa</Link></main>,
});
function Restaurant() {
 const { data: liveMenu } = useSuspenseQuery(menuQuery);
 const search = Route.useSearch(); const navigate = Route.useNavigate(); const hydrated = useHydrated(); const { session } = useRestaurantSession();
 const lang: Language = search.lang === 'hi' || search.lang === 'or' ? search.lang : 'en'; const c = copy[lang];
 const category = search.category ?? 'all';
 const preview = liveMenu.length === 0;
 const items = preview ? sampleMenu : liveMenu;
 const [dietFilter, setDietFilter] = useState<'all' | 'veg' | 'nonveg'>('all');
 const [searchQuery, setSearchQuery] = useState('');
 const [categoryIndexOpen, setCategoryIndexOpen] = useState(false);
 const [selectedDish, setSelectedDish] = useState<MenuItem | null>(null);
 const categoryCounts = (() => {
  const counts = new Map<string, number>();
  for (const i of items) {
   if (dietFilter === 'veg' && !i.vegetarian) continue;
   if (dietFilter === 'nonveg' && i.vegetarian) continue;
   counts.set(i.category, (counts.get(i.category) ?? 0) + 1);
  }
  return Array.from(counts.entries()).map(([name, cnt]) => ({ name, count: cnt }));
 })();
 const visible = items.filter(i => {
  if (dietFilter === 'veg' && !i.vegetarian) return false;
  if (dietFilter === 'nonveg' && i.vegetarian) return false;
  if (category !== 'all' && i.category !== category) return false;
  const q = searchQuery.trim().toLowerCase();
  if (q && !`${i.name_en} ${i.category} ${i.portion ?? ''}`.toLowerCase().includes(q)) return false;
  return true;
 });
 const [cart, setCart] = useState<Record<string, number>>({}); const [cartOpen, setCartOpen] = useState(false); const [playing, setPlaying] = useState(false); const videoRef = useRef<HTMLVideoElement>(null);
 const [table, setTable] = useState(search.table && search.table >= 1 && search.table <= 999 ? String(Math.floor(search.table)) : '');
 const [name, setName] = useState(''); const [email, setEmail] = useState(''); const [notes, setNotes] = useState(''); const [orderId, setOrderId] = useState('');
 const count = items.reduce((sum, i) => sum + (cart[i.id] ?? 0), 0); const total = cartTotal(items, cart); const orderFn = useServerFn(placeOrder);
 const { profile: activeProfile, justSettled, refresh: refreshTableProfile, dismissSettled } = useActiveTableProfile();
 const order = useMutation({
   mutationFn: orderFn,
   onSuccess: result => {
     setCart({});
     setOrderId('');
     if (result?.session) {
       saveStoredTableProfile({
         sessionId: result.session.id,
         sessionToken: result.session.session_token,
         tableNumber: result.session.table_number,
         guestName: result.session.guest_name,
         savedAt: Date.now(),
       });
     }
   },
 });
 useEffect(() => { document.documentElement.lang = lang; }, [lang]);
 useEffect(() => { const preference = window.matchMedia('(prefers-reduced-motion: reduce)'); const sync = () => setPlaying(!preference.matches); sync(); preference.addEventListener('change', sync); return () => preference.removeEventListener('change', sync); }, []);
 useEffect(() => { if (!videoRef.current) return; if (playing) void videoRef.current.play().catch(() => setPlaying(false)); else videoRef.current.pause(); }, [playing]);
 const update = (id: string, delta: number) => { order.reset(); setOrderId(''); setCart(current => changeQuantity(current, id, delta)); };
 const jump = () => document.getElementById('menu')?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
 return <div className="restaurant-page">
  <header className="site-header"><Link to="/" search={{ lang }} className="wordmark" aria-label="MAA Hotel and Restaurant home"><span className="brand-symbol"><Waves size={28}/></span><span><strong>MAA</strong><small>Hotel and Restaurant</small></span></Link>
   <nav aria-label="Main navigation"><a href="#story">{c.story}</a></nav>
   <div className="header-actions"><Globe2 className="language-icon" size={17}/><Select value={lang} onValueChange={value => void navigate({ to: '.', search: p => ({ ...p, lang: value }), resetScroll: false })}><SelectTrigger aria-label="Language" className="language-select"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="en">English</SelectItem><SelectItem value="hi">हिन्दी</SelectItem><SelectItem value="or">ଓଡ଼ିଆ</SelectItem></SelectContent></Select>
    <button className="header-cart" onClick={() => { order.reset(); refreshTableProfile(); setCartOpen(true); }}><ShoppingBag size={17}/><span>{c.order}</span>{activeProfile && <span className="header-cart-tab-dot" aria-label="Active table tab"/>}<b>{count}</b></button>
   </div>
  </header>
  <main>
   <section className="coastal-hero"><img className="hero-image" src={poster.url} width={1280} height={720} alt="Gentle waves on a palm-lined beach" fetchPriority="high"/><video ref={videoRef} className="hero-video" poster={poster.url} src={hydrated ? video.url : undefined} autoPlay={playing} muted loop playsInline preload="metadata" aria-hidden="true"/><div className="hero-shade"/>
    <motion.div className="hero-content" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.55, ease: 'easeOut' }}><span className="eyebrow hero-eyebrow"><span/> {c.eyebrow}</span><h1>{c.line1}<br/><em>{c.line2}</em></h1><p>{c.intro}</p><button className="primary-button hero-cta" onClick={jump}>{c.browse}<ArrowRight size={18}/></button><div className="hero-note"><Sun size={17}/><span>{lang === 'en' ? 'Slow moments. Beautiful meals.' : c.cooked}</span></div></motion.div>
   </section>
   <div className="promise-strip"><span><Fish size={22}/>{c.fresh}</span><span className="promise-steam-item"><CookingPulseLottie size={28}/>{c.cooked}</span><span><QrCode size={21}/>{c.qr}</span></div>
   <section className="menu-section page-section" id="menu"><div className="section-heading"><div><span className="eyebrow">{c.label}</span><h2>{c.title}</h2><p>{c.subtitle}</p></div><span className="handwritten">{lang === 'en' ? 'Made with love, served with a smile.' : c.cooked}<span>↘</span></span></div>
    <div className="menu-sticky-controls">
     <div className="menu-search-row">
      <div className="menu-search-box"><Search size={16}/><input type="search" placeholder="Search 145 dishes (e.g. Handi, Pomfret, Thali)..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} aria-label="Search menu dishes"/>{searchQuery && <button type="button" className="search-clear-btn" aria-label="Clear search" onClick={() => setSearchQuery('')}><X size={14}/></button>}</div>
      <div className="diet-pills" role="group" aria-label="Dietary filter">
       <button type="button" className={dietFilter === 'all' ? 'diet-pill active' : 'diet-pill'} onClick={() => setDietFilter('all')}>All ({items.length})</button>
       <button type="button" className={dietFilter === 'veg' ? 'diet-pill active' : 'diet-pill'} onClick={() => setDietFilter('veg')}><span className="diet-dot veg"/> Veg Only</button>
       <button type="button" className={dietFilter === 'nonveg' ? 'diet-pill active' : 'diet-pill'} onClick={() => setDietFilter('nonveg')}><span className="diet-dot nonveg"/> Non-Veg</button>
      </div>
     </div>
     <div className="menu-toolbar"><div className="category-list category-jump-bar" aria-label="Menu categories"><button type="button" className={category === 'all' ? 'category active' : 'category'} aria-pressed={category === 'all'} onClick={() => void navigate({ to: '.', search: p => ({ ...p, category: undefined }), resetScroll: false })}>{c.all} ({items.length})</button>{categoryCounts.map(({ name: catName, count: catCount }) => <button type="button" key={catName} className={category === catName ? 'category active' : 'category'} aria-pressed={category === catName} onClick={() => void navigate({ to: '.', search: p => ({ ...p, category: category === catName ? undefined : catName }), resetScroll: false })}>{catName} ({catCount})</button>)}</div><span className="menu-note"><span className="status-dot"/>{preview ? c.sample : `${visible.length} dishes`}</span></div>
    </div>
    <div className="food-grid">{visible.map((item, index) => <motion.article className="food-card" key={item.id} layout="position" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.22 }}><div className="food-image-wrap food-card-trigger" onClick={() => setSelectedDish(item)} role="button" tabIndex={0} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelectedDish(item); } }} aria-label={`View details for ${itemName(item, lang)}`}><img src={itemPhoto(item)} alt={itemName(item, lang)} width={800} height={600} loading="lazy" decoding="async"/>{preview && <span className="food-badge">{lang === 'en' ? ['Coastal favourite','Seafood special','A taste of home'][index] : c.preview}</span>}<span className={`diet-mark ${item.vegetarian ? 'veg' : 'nonveg'}`} aria-label={item.vegetarian ? 'Vegetarian' : 'Non-vegetarian'}><span/></span></div><div className="food-content"><div className="food-category">{item.category}{item.portion ? ` · ${item.portion}` : ''}</div><h3 className="food-card-trigger" onClick={() => setSelectedDish(item)}>{itemName(item, lang)}</h3>{itemDescription(item, lang) && <p>{itemDescription(item, lang)}</p>}<div className="food-footer"><strong>{money(item.price_paise)}</strong>{(cart[item.id] ?? 0) > 0 ? <div className="quantity"><button type="button" aria-label={`${c.remove} ${itemName(item,lang)}`} onClick={() => update(item.id, -1)}><Minus size={15}/></button><span aria-live="polite">{cart[item.id]}</span><button type="button" aria-label={`${c.add} ${itemName(item,lang)}`} disabled={(cart[item.id] ?? 0) >= 20} onClick={() => update(item.id, 1)}><Plus size={15}/></button></div> : <button type="button" className="add-button" aria-label={`${c.add} ${itemName(item, lang)}`} onClick={() => update(item.id, 1)}>{c.add}<Plus size={15}/></button>}</div></div></motion.article>)}</div>
    {visible.length === 0 && <p className="empty-category">{c.noItems}</p>}
    <p className="menu-footnote">{preview ? (lang === 'en' ? 'A first look at our flavours. Photos are illustrative; dishes and prices will be confirmed by the restaurant.' : c.sample) : (lang === 'en' ? 'Please tell our team about any food allergies before ordering.' : c.notes)}</p>
   </section>
   <section className="story-section page-section" id="story"><div className="story-photo"><img src={thali.url} alt="A colourful traditional Odia thali" width={1472} height={1104} loading="lazy"/><div className="story-stamp"><Sun size={28}/><span>Odia soul.<br/>Coastal heart.</span></div></div><div className="story-copy"><span className="eyebrow">{c.storyLabel}</span><h2>{c.storyTitle}</h2><p>{c.storyText}</p><button className="text-button" onClick={jump}>{c.storyLink}<ArrowRight size={18}/></button><Waves className="story-waves" size={58} strokeWidth={1}/></div></section>
   <section className="how-section page-section"><div className="how-heading"><span className="eyebrow">{c.orderLabel}</span><h2>{c.orderTitle}</h2><p>{c.orderText}</p></div><div className="order-steps">{[{ Icon: QrCode, text: c.step1 },{ Icon: Utensils, text: c.step2 },{ Icon: ShoppingBag, text: c.step3 }].map(({ Icon, text }, i) => <div className="order-step" key={text}><div className="step-icon"><Icon size={25}/><span>0{i+1}</span></div><h3>{text}</h3></div>)}</div></section>
   <GoogleReviewsMarquee/>
   <section className="visit-section page-section" id="visit" aria-label="Hours and Location">
    <div className="visit-heading"><span className="eyebrow">VISIT MAA</span><h2>Hours &amp; Location</h2><p>Find us near Chandipur sea beach for coastal seafood, thalis, and family dining.</p></div>
    <div className="visit-grid"><OpeningHoursCard/><LocationSection/></div>
   </section>
  </main>
  <footer className="site-footer"><div className="footer-top"><div className="wordmark"><Waves size={32}/><span><strong>MAA</strong><small>Hotel and Restaurant</small></span></div><p>{c.footer}</p><Link to="/owner">{session ? c.owner : (lang === 'en' ? 'Owner sign in' : c.owner)}<ArrowRight size={14}/></Link></div><div className="footer-bottom"><span>© {new Date().getFullYear()} MAA Hotel and Restaurant</span><span>Made for good food & good company <Sun size={12}/></span></div></footer>
  <AnimatePresence>
   {!cartOpen && <motion.button key="menu-idx" type="button" className={count > 0 ? 'floating-menu-index with-cart' : 'floating-menu-index'} onClick={() => setCategoryIndexOpen(true)} aria-label="Open menu categories" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} whileTap={{ scale: 0.95 }}><BookOpen size={17}/><span>Menu</span></motion.button>}
  </AnimatePresence>
  <AnimatePresence>
   {count > 0 && !cartOpen && <motion.button key="float-cart" className="floating-cart" onClick={() => { order.reset(); setCartOpen(true); }} initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 24 }} transition={{ type: 'spring', stiffness: 360, damping: 28 }} whileTap={{ scale: 0.98 }}><ShoppingBag size={20}/><span>{count} · {c.order}</span><strong>{money(total)}<ArrowRight size={17}/></strong></motion.button>}
  </AnimatePresence>
  <CustomModal open={Boolean(selectedDish)} onClose={() => setSelectedDish(null)} title={selectedDish ? itemName(selectedDish, lang) : ''} description={selectedDish ? `${selectedDish.category}${selectedDish.portion ? ` · ${selectedDish.portion}` : ''}` : ''} maxWidth={480}>
   {selectedDish && <div className="dish-detail-modal">
    <div className="dish-detail-photo"><img src={itemPhoto(selectedDish)} alt={itemName(selectedDish, lang)}/><span className={`diet-mark ${selectedDish.vegetarian ? 'veg' : 'nonveg'}`}><span/></span></div>
    {itemDescription(selectedDish, lang) && <p className="dish-detail-desc">{itemDescription(selectedDish, lang)}</p>}
    <div className="dish-detail-footer">
     <div className="dish-detail-price"><small>Price</small><strong>{money(selectedDish.price_paise)}</strong></div>
     {(cart[selectedDish.id] ?? 0) > 0 ? <div className="quantity"><button type="button" aria-label={`${c.remove} ${itemName(selectedDish, lang)}`} onClick={() => update(selectedDish.id, -1)}><Minus size={15}/></button><span aria-live="polite">{cart[selectedDish.id]}</span><button type="button" aria-label={`${c.add} ${itemName(selectedDish, lang)}`} disabled={(cart[selectedDish.id] ?? 0) >= 20} onClick={() => update(selectedDish.id, 1)}><Plus size={15}/></button></div> : <button type="button" className="primary-button" onClick={() => update(selectedDish.id, 1)}>{c.add} <Plus size={16}/></button>}
    </div>
   </div>}
  </CustomModal>
  <CustomModal open={categoryIndexOpen} onClose={() => setCategoryIndexOpen(false)} title="Menu Categories" description="Select a category to filter the menu." maxWidth={440}>
   <div className="category-index-list">{categoryCounts.map(({ name: catName, count: catCount }) => <button key={catName} type="button" className={category === catName ? 'category-index-row active' : 'category-index-row'} onClick={() => { setCategoryIndexOpen(false); void navigate({ to: '.', search: p => ({ ...p, category: catName }), resetScroll: false }); document.getElementById('menu')?.scrollIntoView({ behavior: 'smooth' }); }}><span>{catName}</span><strong>{catCount}</strong></button>)}</div>
  </CustomModal>
  <CustomModal open={cartOpen} onClose={() => { setCartOpen(false); if (justSettled) dismissSettled(); }} title={order.isSuccess ? c.success : c.order} description={order.isSuccess ? order.data?.orderCode : c.cartIntro} maxWidth={500}>
   {(activeProfile || justSettled) && <div className="dialog-active-profile-wrap"><ActiveTableProfilePanel profile={activeProfile} justSettled={justSettled} onDismissSettled={dismissSettled} onAddMoreDishes={() => { setCartOpen(false); jump(); }}/></div>}
   {order.isSuccess ? <div className="order-success"><OrderSuccessLottie size={96}/><p>{lang === 'en' ? 'Please keep this order reference. Payment is handled at the restaurant.' : c.success}</p></div> : <><div className="cart-lines">{count === 0 ? (!activeProfile && <p>{c.cartEmpty}</p>) : items.filter(i => (cart[i.id] ?? 0) > 0).map(i => <div className="cart-line" key={i.id}><img src={itemPhoto(i)} alt="" width={64} height={64}/><div><strong>{itemName(i,lang)}</strong><small>{money(i.price_paise)}</small></div><div className="quantity"><button type="button" aria-label={`${c.remove} ${itemName(i,lang)}`} disabled={order.isPending} onClick={() => update(i.id,-1)}><Minus size={13}/></button><span>{cart[i.id]}</span><button type="button" aria-label={`${c.add} ${itemName(i,lang)}`} disabled={order.isPending || (cart[i.id] ?? 0) >= 20} onClick={() => update(i.id,1)}><Plus size={13}/></button></div></div>)}</div>{count > 0 && <form onSubmit={e => { e.preventDefault(); if (preview) return; const id = orderId || crypto.randomUUID(); setOrderId(id); order.mutate({ data: { id, table: Number(table), name, email, notes, total, items: items.filter(i => (cart[i.id] ?? 0) > 0).map(i => ({ id: i.id, quantity: cart[i.id] ?? 0 })) } }); }}><div className="cart-fields"><label>{c.table}<input type="number" min="1" max="999" required value={table} disabled={order.isPending} onChange={e => { setTable(e.target.value); setOrderId(''); }}/></label><label>{c.name}<input maxLength={80} value={name} disabled={order.isPending} onChange={e => { setName(e.target.value); setOrderId(''); }}/></label></div><label>{c.email}<input type="email" maxLength={160} placeholder="you@example.com" value={email} disabled={order.isPending} onChange={e => { setEmail(e.target.value); setOrderId(''); }}/></label><label>{c.notes}<textarea rows={2} maxLength={500} value={notes} disabled={order.isPending} onChange={e => { setNotes(e.target.value); setOrderId(''); }}/></label><div className="cart-total"><span>{c.subtotal}</span><strong>{money(total)}</strong></div>{preview && <p className="preview-notice">{c.demo}</p>}{order.isError && <p className="form-error" role="alert">{order.error.message}</p>}<button className="primary-button send-order" type="submit" disabled={preview || order.isPending}>{order.isPending ? c.sending : c.send}<ArrowRight size={17}/></button></form>}</>}
  </CustomModal>
 </div>;
}

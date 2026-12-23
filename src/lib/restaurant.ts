import { z } from 'zod';
import type { Tables } from '@/integrations/supabase/types';
import fish from '@/assets/pomfret-fry.png.asset.json';
import prawn from '@/assets/prawn-curry.png.asset.json';
import thali from '@/assets/odia-thali.png.asset.json';

export type MenuItem = Tables<'menu_items'> & {
  image_url?: string;
  portion?: string;
  storage_key?: string;
};
export type Language = 'en' | 'hi' | 'or';
export const photos: Record<string, string> = {
  fish: fish.url,
  prawn: prawn.url,
  thali: thali.url,
  'special-veg-thali': '/menu/special-veg-thali.jpg',
  'chicken-thali': '/menu/chicken-thali.jpg',
  'fish-thali': '/menu/fish-thali.jpg',
  'chicken-biryani': '/menu/chicken-biryani.jpg',
  'prawn-biryani': '/menu/prawn-biryani.jpg',
  'veg-biryani': '/menu/veg-biryani.jpg',
  'crab-masala': '/menu/crab-masala.jpg',
  'prawn-curry': '/menu/prawn-curry.jpg',
  'chicken-chilli': '/menu/chicken-chilli.jpg',
  'chicken-handi': '/menu/chicken-handi.jpg',
  'chicken-do-pyaza': '/menu/chicken-do-pyaza.jpg',
  'chicken-curry': '/menu/chicken-curry.jpg',
  'egg-tadka': '/menu/egg-tadka.jpg',
  'butter-tandoori-roti': '/menu/butter-tandoori-roti.jpg',
  'laccha-paratha': '/menu/laccha-paratha.jpg',
  roti: '/menu/roti.jpg',
  coffee: '/menu/coffee.jpg',
};
export const money = (paise: number) =>
  paise > 0 ? `₹${(paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}` : 'Ask at table';
export const itemName = (item: MenuItem, lang: Language) => lang === 'hi' ? item.name_hi || item.name_en : lang === 'or' ? item.name_or || item.name_en : item.name_en;
export const itemDescription = (item: MenuItem, lang: Language) => lang === 'hi' ? item.description_hi || item.description_en : lang === 'or' ? item.description_or || item.description_en : item.description_en;
export const itemPhoto = (item: MenuItem) => {
  if (item.image_url && item.image_url.trim().length > 0) {
    return item.image_url;
  }
  const slug = item.name_en.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return photos[slug] ?? photos[item.image_key] ?? thali.url;
};
export const menuInput = z.object({
  id: z.string().uuid().optional(), name_en: z.string().trim().min(1).max(120), name_hi: z.string().trim().max(120), name_or: z.string().trim().max(120),
  description_en: z.string().trim().max(500), description_hi: z.string().trim().max(500), description_or: z.string().trim().max(500),
  price_paise: z.number().int().min(1).max(1000000), category: z.enum(['seafood', 'odia', 'vegetarian', 'drinks']), image_key: z.enum(['fish', 'prawn', 'thali']), vegetarian: z.boolean(), available: z.boolean(),
});
export const orderInput = z.object({
  id: z.string().uuid(),
  table: z.number().int().min(1).max(999),
  name: z.string().trim().max(80),
  email: z
    .string()
    .trim()
    .max(160)
    .optional()
    .default('')
    .refine(val => val === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val), 'Please enter a valid email address.'),
  notes: z.string().trim().max(500),
  items: z.array(z.object({ id: z.string().uuid(), quantity: z.number().int().min(1).max(20) })).min(1).max(30),
  total: z.number().int().min(0),
}).refine(d => new Set(d.items.map(i => i.id)).size === d.items.length, 'Duplicate menu item');
export function cartTotal(items: MenuItem[], cart: Record<string, number>) { return items.reduce((sum, item) => sum + item.price_paise * (cart[item.id] ?? 0), 0); }
export function changeQuantity(cart: Record<string, number>, id: string, change: number) { const next = { ...cart }; const quantity = Math.max(0, Math.min(20, (next[id] ?? 0) + change)); if (quantity === 0) delete next[id]; else next[id] = quantity; return next; }
const sample = (id: string, name_en: string, name_hi: string, name_or: string, description_en: string, description_hi: string, description_or: string, price_paise: number, category: string, image_key: string, vegetarian = false): MenuItem => ({ id, name_en, name_hi, name_or, description_en, description_hi, description_or, price_paise, category, image_key, vegetarian, available: true, created_at: '' });
export const sampleMenu: MenuItem[] = [
  sample(
    'special-veg-thali',
    'Special Veg Thali',
    'स्पेशल वेज थाली',
    'ସ୍ପେଶାଲ୍ ଭେଜ୍ ଥାଳି',
    'Traditional vegetarian platter highlighted by diners for full, balanced flavor.',
    'पारंपरिक शाकाहारी थाली, भरपूर और संतुलित स्वाद के लिए प्रसिद्ध।',
    'ପାରମ୍ପରିକ ନିରାମିଷ ଥାଳି, ସନ୍ତୁଳିତ ଓ ଘରୋଇ ସ୍ୱାଦ ସହିତ।',
    0,
    'odia',
    'special-veg-thali',
    true
  ),
  sample(
    'chicken-thali',
    'Chicken Thali',
    'चिकन थाली',
    'ଚିକେନ୍ ଥାଳି',
    'Hearty lunch thali served with spiced chicken curry and accompaniments.',
    'मसालेदार चिकन करी और संगत व्यंजनों के साथ भरपूर दोपहर की थाली।',
    'ମସଲାଦାର ଚିକେନ୍ ତରକାରୀ ଓ ଭାତ ସହିତ ସମ୍ପୂର୍ଣ୍ଣ ଥାଳି।',
    0,
    'odia',
    'chicken-thali',
    false
  ),
  sample(
    'fish-thali',
    'Fish Thali',
    'फिश थाली',
    'ମାଛ ଥାଳି',
    'Coastal-style fish meal platter frequently paired with lunch dining near Chandipur beach.',
    'चांदीपुर समुद्र तट के पास लोकप्रिय तटीय शैली की मछली थाली।',
    'ଚାନ୍ଦିପୁର ବେଳାଭୂମି ନିକଟରେ ଲୋକପ୍ରିୟ ଉପକୂଳୀୟ ମାଛ ଥାଳି।',
    0,
    'seafood',
    'fish-thali',
    false
  ),
  sample(
    'chicken-biryani',
    'Chicken Biryani',
    'चिकन बिरयानी',
    'ଚିକେନ୍ ବିରିୟାନୀ',
    'Aromatic spiced rice layered with tender chicken; one of the most praised dishes in reviews.',
    'नरम चिकन और सुगंधित मसालेदार चावल की परतदार बिरयानी।',
    'ସୁଗନ୍ଧିତ ମସଲା ଭାତ ଓ ନରମ ଚିକେନ୍‌ରେ ପ୍ରସ୍ତୁତ ଲୋକପ୍ରିୟ ବିରିୟାନୀ।',
    0,
    'odia',
    'chicken-biryani',
    false
  ),
  sample(
    'prawn-biryani',
    'Prawn Biryani',
    'प्रॉन बिरयानी',
    'ଚିଙ୍ଗୁଡ଼ି ବିରିୟାନୀ',
    'Fragrant coastal biryani cooked with spiced prawns.',
    'मसालेदार झींगों के साथ पकाई गई सुगंधित तटीय बिरयानी।',
    'ମସଲାଦାର ଚିଙ୍ଗୁଡ଼ି ସହିତ ରନ୍ଧା ସୁଗନ୍ଧିତ ଉପକୂଳୀୟ ବିରିୟାନୀ।',
    0,
    'seafood',
    'prawn-biryani',
    false
  ),
  sample(
    'veg-biryani',
    'Veg Biryani',
    'वेज बिरयानी',
    'ଭେଜ୍ ବିରିୟାନୀ',
    'Flavorful spiced vegetable rice cooked with whole aromatics.',
    'साबुत मसालों और सब्ज़ियों के साथ पकाया गया स्वादिष्ट पुलाव।',
    'ସୁଗନ୍ଧିତ ମସଲା ଓ ପରିବା ସହିତ ପ୍ରସ୍ତୁତ ସ୍ୱାଦିଷ୍ଟ ଭେଜ୍ ବିରିୟାନୀ।',
    0,
    'vegetarian',
    'veg-biryani',
    true
  ),
  sample(
    'crab-masala',
    'Crab Masala',
    'क्रैब मसाला',
    'କଙ୍କଡ଼ା ମସଲା',
    'Fresh crab simmered in a rich, spicy coastal masala gravy.',
    'गाढ़ी, तीखी तटीय मसाला ग्रेवी में पका ताज़ा केकड़ा।',
    'ଗାଢ଼ ଓ ମସଲାଦାର ଉପକୂଳୀୟ ଝୋଳରେ ରନ୍ଧା ତାଜା କଙ୍କଡ଼ା।',
    0,
    'seafood',
    'crab-masala',
    false
  ),
  sample(
    'prawn-curry',
    'Special Prawn Dish',
    'स्पेशल प्रॉन डिश',
    'ସ୍ପେଶାଲ୍ ଚିଙ୍ଗୁଡ଼ି ତରକାରୀ',
    'Fresh, well-seasoned coastal prawn preparation highlighted by diners.',
    'ताज़े और मसालेदार तटीय झींगों का विशेष व्यंजन।',
    'ତାଜା ଓ ସୁସ୍ୱାଦୁ ଉପକୂଳୀୟ ଚିଙ୍ଗୁଡ଼ିର ବିଶେଷ ବ୍ୟଞ୍ଜନ।',
    0,
    'seafood',
    'prawn-curry',
    false
  ),
  sample(
    'chicken-chilli',
    'Chicken Chilli',
    'चिकन चिली',
    'ଚିକେନ୍ ଚିଲି',
    'Crisp Indo-Chinese chicken tossed with green chillies, peppers, onions, and savoury spices.',
    'हरी मिर्च, शिमला मिर्च, प्याज़ और मसालों के साथ कुरकुरा इंडो-चाइनीज़ चिकन।',
    'କଞ୍ଚା ଲଙ୍କା, କ୍ୟାପ୍ସିକମ୍ ଓ ପିଆଜ ସହିତ କ୍ରିସ୍ପି ଚିକେନ୍ ଚିଲି।',
    0,
    'odia',
    'chicken-chilli',
    false
  ),
  sample(
    'chicken-handi',
    'Chicken Handi',
    'चिकन हांडी',
    'ଚିକେନ୍ ହାଣ୍ଡି',
    'Slow-cooked, rich spiced chicken curry frequently ordered for dinner.',
    'धीमी आँच पर पकी गाढ़ी मसालेदार चिकन करी।',
    'ଧିମା ଆଞ୍ଚରେ ରନ୍ଧା ଗାଢ଼ ମସଲାଦାର ଚିକେନ୍ ହାଣ୍ଡି।',
    0,
    'odia',
    'chicken-handi',
    false
  ),
  sample(
    'chicken-do-pyaza',
    'Chicken Do Pyaza',
    'चिकन दो प्याज़ा',
    'ଚିକେନ୍ ଦୋ ପିଆଜା',
    'Savory North Indian chicken curry finished with double-layered onions and warming spices.',
    'दोहरी प्याज़ और गरम मसालों के साथ स्वादिष्ट चिकन करी।',
    'ପ୍ରଚୁର ପିଆଜ ଓ ଗରମ ମସଲାରେ ପ୍ରସ୍ତୁତ ସୁସ୍ୱାଦୁ ଚିକେନ୍।',
    0,
    'odia',
    'chicken-do-pyaza',
    false
  ),
  sample(
    'chicken-curry',
    'Chicken Curry',
    'चिकन करी',
    'ଚିକେନ୍ ତରକାରୀ',
    'Classic home-style spiced chicken curry.',
    'पारंपरिक घर जैसी मसालेदार चिकन करी।',
    'ପାରମ୍ପରିକ ଘରୋଇ ଶୈଳୀର ମସଲାଦାର ଚିକେନ୍ ତରକାରୀ।',
    0,
    'odia',
    'chicken-curry',
    false
  ),
  sample(
    'egg-tadka',
    'Egg Tadka',
    'एग तड़का',
    'ଅଣ୍ଡା ତଡ଼କା',
    'Spiced lentil tadka folded with scrambled egg; a repeat dinner favorite with rotis.',
    'भुने हुए अंडे के साथ मसालेदार दाल तड़का; रोटियों के साथ पसंदीदा व्यंजन।',
    'ଅଣ୍ଡା ଭୁଜିଆ ସହିତ ମସଲାଦାର ଡାଲି ତଡ଼କା; ରୁଟି ସହିତ ବେଶ୍ ଲୋକପ୍ରିୟ।',
    0,
    'odia',
    'egg-tadka',
    false
  ),
  sample(
    'butter-tandoori-roti',
    'Butter Tandoori Roti',
    'बटर तंदूरी रोटी',
    'ବଟର୍ ତନ୍ଦୁରୀ ରୁଟି',
    'Clay-oven whole-wheat flatbread brushed with butter.',
    'मक्खन लगी तंदूर में सिकी गेहूँ की रोटी।',
    'ତନ୍ଦୁରରେ ସେକା ବଟର୍ ଲଗା ଗହମ ରୁଟି।',
    0,
    'vegetarian',
    'butter-tandoori-roti',
    true
  ),
  sample(
    'laccha-paratha',
    'Laccha Paratha',
    'लच्छा पराठा',
    'ଲଚ୍ଛା ପରଟା',
    'Crisp, multi-layered flaky Indian flatbread.',
    'कुरकुरा, कई परतों वाला लच्छेदार पराठा।',
    'କ୍ରିସ୍ପି ଓ ବହୁ ସ୍ତର ବିଶିଷ୍ଟ ଲଚ୍ଛା ପରଟା।',
    0,
    'vegetarian',
    'laccha-paratha',
    true
  ),
  sample(
    'roti',
    'Roti (Tawa)',
    'तवा रोटी',
    'ତାୱା ରୁଟି',
    'Soft whole-wheat flatbread.',
    'मुलायम तवे पर सिकी गेहूँ की रोटी।',
    'ନରମ ତାୱା ସେକା ଗହମ ରୁଟି।',
    0,
    'vegetarian',
    'roti',
    true
  ),
  sample(
    'coffee',
    'Coffee',
    'कॉफ़ी',
    'କଫି',
    'Freshly brewed hot coffee listed among the restaurant\'s offerings.',
    'ताज़ी बनी गरमागरम कॉफ़ी।',
    'ତାଜା ପ୍ରସ୍ତୁତ ଗରମ କଫି।',
    0,
    'drinks',
    'coffee',
    true
  ),
];
export const copy = {
 en: { menu: 'Our menu', story: 'Our story', order: 'Your order', browse: 'Explore the menu', eyebrow: 'ODIA SOUL. OCEAN BREEZE.', line1: 'Good food.', line2: 'Great tides.', intro: 'A taste of Odisha, a little sea breeze, and a table that feels like home. Welcome to Maa.', fresh: 'Fresh coastal flavours', cooked: 'Made with Odia love', qr: 'Scan. Choose. Enjoy.', label: 'FROM OUR KITCHEN', title: 'A little coast on your plate.', subtitle: 'Comforting classics and seaside favourites, made to make your day.', all: 'All dishes', seafood: 'Seafood', odia: 'Odia favourites', vegetarian: 'Vegetarian', drinks: 'Drinks', add: 'Add', sample: 'Sample menu & prices · Final menu coming soon', storyLabel: 'A LITTLE ABOUT MAA', storyTitle: 'Come for the food. Stay for the feeling.', storyText: 'There’s something special about a meal by the sea. At Maa Hotel and Restaurant, we bring the warmth of Odia cooking to the coast — familiar flavours, generous plates, and a place to slow down.', storyLink: 'Find your next favourite', orderLabel: 'YOUR TABLE. YOUR PACE.', orderTitle: 'Less waiting. More enjoying.', orderText: 'Scan your table’s QR code, pick something delicious, and send your order straight to our kitchen. No app. No fuss.', step1: 'Scan your table QR', step2: 'Choose your favourites', step3: 'Order & enjoy', cartEmpty: 'Your table is waiting for something delicious.', cartIntro: 'Freshly made, just for your table.', table: 'Table number', name: 'Your name (optional)', email: 'Email (optional)', notes: 'Kitchen notes (optional)', subtotal: 'Total', send: 'Send to kitchen', sending: 'Sending…', demo: 'This is a preview. Sample dishes cannot be sent to the kitchen.', success: 'Your order is with our kitchen!', owner: 'Owner workspace', footer: 'Odia flavours. Seaside memories.', pause: 'Pause seaside video', play: 'Play seaside video', remove: 'Remove', close: 'Close', noItems: 'No dishes in this category yet.', preview: 'Preview order' },
 hi: { menu: 'हमारा मेन्यू', story: 'हमारी कहानी', order: 'आपका ऑर्डर', browse: 'मेन्यू देखें', eyebrow: 'ओड़िया स्वाद। समुद्री हवा।', line1: 'अच्छा खाना।', line2: 'समंदर का साथ।', intro: 'ओडिशा का स्वाद, समुद्री हवा और घर जैसा अपनापन। माँ में आपका स्वागत है।', fresh: 'ताज़े तटीय स्वाद', cooked: 'ओड़िया प्यार से बनाया', qr: 'स्कैन करें। चुनें। आनंद लें।', label: 'हमारी रसोई से', title: 'आपकी थाली में तट का स्वाद।', subtitle: 'घर जैसे स्वाद और समुद्र किनारे के पसंदीदा व्यंजन।', all: 'सभी व्यंजन', seafood: 'समुद्री भोजन', odia: 'ओड़िया पसंदीदा', vegetarian: 'शाकाहारी', drinks: 'पेय', add: 'जोड़ें', sample: 'नमूना मेन्यू और कीमतें · असली मेन्यू जल्द आएगा', storyLabel: 'माँ के बारे में', storyTitle: 'स्वाद के लिए आएँ। अपनापन साथ ले जाएँ।', storyText: 'समुद्र किनारे भोजन की बात ही अलग है। माँ होटल एंड रेस्टोरेंट में ओड़िया खाना, भरपूर स्वाद और सुकून के पल मिलते हैं।', storyLink: 'अपना पसंदीदा व्यंजन चुनें', orderLabel: 'आपकी मेज़। आपका समय।', orderTitle: 'कम इंतज़ार। ज़्यादा आनंद।', orderText: 'अपनी मेज़ का QR स्कैन करें, व्यंजन चुनें और ऑर्डर सीधे रसोई में भेजें। ऐप की ज़रूरत नहीं।', step1: 'मेज़ का QR स्कैन करें', step2: 'पसंदीदा व्यंजन चुनें', step3: 'ऑर्डर करें और आनंद लें', cartEmpty: 'कुछ स्वादिष्ट व्यंजन जोड़ें।', cartIntro: 'आपकी मेज़ के लिए ताज़ा बनाया गया।', table: 'मेज़ नंबर', name: 'आपका नाम (वैकल्पिक)', email: 'ईमेल (वैकल्पिक)', notes: 'रसोई के लिए निर्देश (वैकल्पिक)', subtotal: 'कुल', send: 'रसोई में भेजें', sending: 'भेज रहे हैं…', demo: 'यह केवल पूर्वावलोकन है। नमूना व्यंजन रसोई में नहीं भेजे जा सकते।', success: 'आपका ऑर्डर रसोई में पहुँच गया!', owner: 'मालिक का कार्यक्षेत्र', footer: 'ओड़िया स्वाद। समुद्री यादें।', pause: 'समुद्र का वीडियो रोकें', play: 'समुद्र का वीडियो चलाएँ', remove: 'हटाएँ', close: 'बंद करें', noItems: 'इस श्रेणी में अभी कोई व्यंजन नहीं है।', preview: 'ऑर्डर पूर्वावलोकन' },
 or: { menu: 'ଆମ ମେନୁ', story: 'ଆମ କାହାଣୀ', order: 'ଆପଣଙ୍କ ଅର୍ଡର', browse: 'ମେନୁ ଦେଖନ୍ତୁ', eyebrow: 'ଓଡ଼ିଆ ସ୍ୱାଦ। ସମୁଦ୍ର ପବନ।', line1: 'ସୁସ୍ୱାଦୁ ଖାଦ୍ୟ।', line2: 'ସମୁଦ୍ରର ସାଥୀ।', intro: 'ଓଡ଼ିଶାର ସ୍ୱାଦ, ସମୁଦ୍ର ପବନ ଓ ଘର ଭଳି ଆଦର। ମା’କୁ ସ୍ୱାଗତ।', fresh: 'ତାଜା ଉପକୂଳ ସ୍ୱାଦ', cooked: 'ଓଡ଼ିଆ ସ୍ନେହରେ ପ୍ରସ୍ତୁତ', qr: 'ସ୍କାନ୍ କରନ୍ତୁ। ବାଛନ୍ତୁ। ଉପଭୋଗ କରନ୍ତୁ।', label: 'ଆମ ରୋଷେଇରୁ', title: 'ଆପଣଙ୍କ ଥାଳିରେ ଉପକୂଳର ସ୍ୱାଦ।', subtitle: 'ଘରୋଇ ସ୍ୱାଦ ଓ ଉପକୂଳର ପ୍ରିୟ ଖାଦ୍ୟ।', all: 'ସବୁ ଖାଦ୍ୟ', seafood: 'ସାମୁଦ୍ରିକ ଖାଦ୍ୟ', odia: 'ଓଡ଼ିଆ ପ୍ରିୟ ଖାଦ୍ୟ', vegetarian: 'ନିରାମିଷ', drinks: 'ପାନୀୟ', add: 'ଯୋଡ଼ନ୍ତୁ', sample: 'ନମୁନା ମେନୁ ଓ ମୂଲ୍ୟ · ଅସଲ ମେନୁ ଶୀଘ୍ର ଆସିବ', storyLabel: 'ମା’ ବିଷୟରେ', storyTitle: 'ସ୍ୱାଦ ପାଇଁ ଆସନ୍ତୁ। ଆଦର ପାଇଁ ରୁହନ୍ତୁ।', storyText: 'ସମୁଦ୍ର କୂଳରେ ଭୋଜନର ଆନନ୍ଦ ଅଲଗା। ମା’ ହୋଟେଲ୍ ଆଣ୍ଡ୍ ରେଷ୍ଟୁରାଣ୍ଟରେ ଓଡ଼ିଆ ରାନ୍ଧଣାର ସ୍ନେହ, ପରିଚିତ ସ୍ୱାଦ ଓ ଆରାମର ଅନୁଭୂତି ମିଳେ।', storyLink: 'ଆପଣଙ୍କ ପ୍ରିୟ ଖାଦ୍ୟ ବାଛନ୍ତୁ', orderLabel: 'ଆପଣଙ୍କ ଟେବୁଲ୍। ଆପଣଙ୍କ ସମୟ।', orderTitle: 'କମ୍ ଅପେକ୍ଷା। ଅଧିକ ଆନନ୍ଦ।', orderText: 'ଟେବୁଲ୍‌ର QR ସ୍କାନ୍ କରନ୍ତୁ, ଖାଦ୍ୟ ବାଛନ୍ତୁ ଓ ରୋଷେଇ ଘରକୁ ଅର୍ଡର ପଠାନ୍ତୁ। କୌଣସି ଆପ୍ ଦରକାର ନାହିଁ।', step1: 'ଟେବୁଲ୍ QR ସ୍କାନ୍ କରନ୍ତୁ', step2: 'ପ୍ରିୟ ଖାଦ୍ୟ ବାଛନ୍ତୁ', step3: 'ଅର୍ଡର କରି ଉପଭୋଗ କରନ୍ତୁ', cartEmpty: 'କିଛି ସୁସ୍ୱାଦୁ ଖାଦ୍ୟ ଯୋଡ଼ନ୍ତୁ।', cartIntro: 'ଆପଣଙ୍କ ଟେବୁଲ୍ ପାଇଁ ତାଜା ପ୍ରସ୍ତୁତ।', table: 'ଟେବୁଲ୍ ନମ୍ବର', name: 'ଆପଣଙ୍କ ନାମ (ଇଚ୍ଛାଧୀନ)', email: 'ଇମେଲ୍ (ଇଚ୍ଛାଧୀନ)', notes: 'ରୋଷେଇ ପାଇଁ ନିର୍ଦ୍ଦେଶ (ଇଚ୍ଛାଧୀନ)', subtotal: 'ମୋଟ', send: 'ରୋଷେଇକୁ ପଠାନ୍ତୁ', sending: 'ପଠାଉଛି…', demo: 'ଏହା ଏକ ନମୁନା। ନମୁନା ଖାଦ୍ୟ ରୋଷେଇକୁ ପଠାଯାଇପାରିବ ନାହିଁ।', success: 'ଆପଣଙ୍କ ଅର୍ଡର ରୋଷେଇରେ ପହଞ୍ଚିଛି!', owner: 'ମାଲିକଙ୍କ କାର୍ଯ୍ୟକ୍ଷେତ୍ର', footer: 'ଓଡ଼ିଆ ସ୍ୱାଦ। ସମୁଦ୍ରର ସ୍ମୃତି।', pause: 'ସମୁଦ୍ର ଭିଡିଓ ବନ୍ଦ କରନ୍ତୁ', play: 'ସମୁଦ୍ର ଭିଡିଓ ଚଲାନ୍ତୁ', remove: 'ହଟାନ୍ତୁ', close: 'ବନ୍ଦ କରନ୍ତୁ', noItems: 'ଏହି ଶ୍ରେଣୀରେ ଏବେ ଖାଦ୍ୟ ନାହିଁ।', preview: 'ଅର୍ଡର ନମୁନା' },
};

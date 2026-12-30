// The app's own account. It posts a few things a day so the home page has something to read, and is always shown as the app, never as a person.
import { STORIES, FILMS } from './public/stories.js';
export const HOST = 'noor-light'; // nobody can sign up with this name: usernames have no hyphen

const POLLS = [
  ['sport', 'بتتفرج على الماتش فين؟', ['في البيت', 'على القهوة', 'مع أصحابي', 'بتابع النتيجة بس']], ['', 'قهوة ولا شاي؟', ['قهوة', 'شاي', 'الاتنين', 'ولا واحد']],
  ['sport', 'أهم مركز في فريق الكورة؟', ['الحارس', 'الدفاع', 'نص الملعب', 'الهجوم']], ['', 'أحسن وقت في اليوم؟', ['الفجر', 'الضهر', 'المغرب', 'آخر الليل']],
  ['art', 'بتحب أنهي أفلام أكتر؟', ['كوميدي', 'أكشن', 'رعب', 'دراما']], ['', 'إجازتك المثالية؟', ['بحر', 'جبال', 'مدينة جديدة', 'سريري']],
  ['sport', 'الأهم في الماتش؟', ['المكسب', 'اللعب الحلو']], ['', 'الأكلة اللي متقدرش تقولها لأ؟', ['محشي', 'كشري', 'مشويات', 'بيتزا']],
  ['money', 'أول الشهر بتعمل إيه؟', ['بحوّش الأول', 'بدفع اللي عليا', 'بشتري اللي نفسي فيه', 'مش باخد بالي']], ['', 'بترد على الرسايل إزاي؟', ['كتابة', 'صوت', 'مكالمة', 'بنسى أرد']],
  ['art', 'بتسمع أغاني إمتى؟', ['في المواصلات', 'وأنا بشتغل', 'قبل النوم', 'طول اليوم']], ['', 'بتصحى إزاي؟', ['من أول منبه', 'من خامس منبه', 'لوحدي', 'حد بيصحيني']],
  ['sport', 'بتلعب رياضة كام مرة في الأسبوع؟', ['كل يوم', 'مرتين تلاتة', 'مرة', 'بتفرج بس']], ['', 'لو معاك يوم فاضي؟', ['أنام', 'أخرج', 'أقعد مع أهلي', 'أخلص اللي متأخر']],
];
const TALKS = [
  ['art', 'فيلم مصري لو جه في التليفزيون لازم تكمله للآخر؟ اكتب اسمه، وخلينا نعمل قايمة سوا 🎬'], ['sport', 'أحلى هدف شفته في حياتك؟ مين جابه، وكنت فين ساعتها؟ ⚽'],
  ['money', 'جرّب أسبوع واحد تكتب كل حاجة بتصرفها، حتى الصغيرة. ناس كتير بتتفاجئ بالحاجات اللي مكنتش واخدة بالها منها. عملتها قبل كده؟ 💰'], ['art', 'أغنية بترجعك لذكرى معينة؟ قول الأغنية، ولو حابب احكي الذكرى 🎵'],
  ['sport', 'لو تقدر ترجع تتفرج على ماتش واحد كأنك أول مرة تشوفه، يبقى أنهي؟ ⚽'], ['money', 'أحسن حاجة اشتريتها وحسيت إنها تستاهل كل جنيه أو ريال؟ 💰'],
  ['art', 'ممثل أو ممثلة بتحب تشوفهم في أي دور؟ ومين نفسك يشتغلوا مع بعض؟ 🎬'], ['sport', 'لعيب معتزل نفسك تشوفه في فريقك النهارده؟ ⚽'],
  ['money', 'أول مرتب أخدته، عملت بيه إيه؟ 💰'], ['art', 'مسلسل ندمت إنك متفرجتش عليه من زمان؟ 📺'],
  ['sport', 'أول تيشيرت فريق لبسته كان بتاع مين؟ ⚽'], ['money', 'نصيحة عن الفلوس اتعلمتها بالطريقة الصعبة؟ 💰'],
  ['art', 'جملة من فيلم بتقولها في حياتك العادية؟ 🎬'], ['sport', 'رياضة غير الكورة بتحب تتابعها؟ 🏀'],
];
const WELCOME = 'أهلا بيك في نور لايت 💡\n\nأنا حساب التطبيق نفسه، مش شخص. هنزّل هنا كل يوم قصة أو سؤال أو استطلاع، وإنت علّق وصوّت براحتك.\n\nلو مش عايز تشوف منشوراتي، اضغط ⋯ واختار حظر.';

const HOUR = 3600000, DAY = 24 * HOUR, SLOTS = [8, 12, 16, 20];
export function runHost({ db, now, publish }) {
  const u = db.get('SELECT id, banned FROM users WHERE username=?', HOST); if (u?.banned) return; // an admin turned it off
  const me = u?.id ?? db.get("INSERT INTO users(username,name,bio,created) VALUES(?,'نور لايت','حساب التطبيق الرسمي',?) RETURNING id", HOST, now()).id;
  const poll = (n) => { const [topic, text, options] = POLLS[n % POLLS.length]; publish(me, { text, topic, poll: options }); }, talk = (n) => { const [topic, text] = TALKS[n % TALKS.length]; publish(me, { text, topic }); }, story = (n) => { const [t, x] = STORIES[n % STORIES.length]; publish(me, { text: `📖 ${t}\n\n${x}`, topic: 'story' }); }, film = (n) => { const [t, x] = FILMS[n % FILMS.length]; publish(me, { text: `🎬 حكاية فيلم: ${t}\n\n${x}\n\nشفته؟ قول رأيك من غير ما تحرق النهاية.`, topic: 'film' }); };
  const local = now() + 3 * HOUR, day = Math.floor(local / DAY); // Riyadh time
  if (!db.get('SELECT 1 x FROM posts WHERE user=?', me)) { talk(day + 1); talk(day + 2); poll(2 * day - 1); story(Math.floor(day / 2) + 1); poll(2 * day - 2); publish(me, { text: WELCOME }); return; }
  const slot = SLOTS.findLastIndex((h) => local % DAY >= h * HOUR); if (slot < 0) return;
  if (db.get('SELECT 1 x FROM posts WHERE user=? AND created>=?', me, day * DAY + SLOTS[slot] * HOUR - 3 * HOUR)) return; // one a slot, and nothing is made up for hours the server slept
  if (slot === 0) { if (day % 2) talk(day + 7); else story(Math.floor(day / 2)); } else if (slot === 1) poll(day); else if (slot === 2) talk(day); else film(day + 1);
}

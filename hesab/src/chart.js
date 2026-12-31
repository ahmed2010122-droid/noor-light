// The chart of accounts a new book starts with: key, number, name, type, parent, and whether it is a heading (g) or a purse (m).
// A asset, L liability, E equity, R revenue, X expense. Keys never change; names, numbers of added accounts and new accounts are the owner's.
export const CHART = `
h1|1|الأصول|A||g
h11|11|الأصول المتداولة|A|h1|g
h111|111|النقدية وما في حكمها|A|h11|g
cash|1111|الخزنة|A|h111|m
bank|1112|البنك|A|h111|m
ar|112|العملاء|A|h11
ret_in|113|ضمان أعمال عند العملاء|A|h11
stock|114|المخزون|A|h11
adv|115|سلف الموظفين|A|h11
vat_in|116|ضريبة المدخلات|A|h11
prepaid|117|مصروفات مدفوعة مقدمًا|A|h11
h12|12|الأصول الثابتة|A|h1|g
fa|121|معدات وسيارات وأثاث|A|h12
fa_dep|122|مجمع الإهلاك|A|h12
h2|2|الخصوم|L||g
h21|21|الخصوم المتداولة|L|h2|g
ap|211|الموردون ومقاولو الباطن|L|h21
ret_out|212|ضمان أعمال محجوز للموردين|L|h21
vat_out|213|ضريبة المخرجات|L|h21
vat_due|214|ضريبة مستحقة للهيئة|L|h21
wages|215|رواتب مستحقة|L|h21
gosi|216|تأمينات اجتماعية مستحقة|L|h21
accrued|217|مصروفات مستحقة|L|h21
h22|22|الخصوم طويلة الأجل|L|h2|g
loans|221|القروض|L|h22
h3|3|حقوق الملكية|E||g
capital|31|رأس المال|E|h3
draw|32|المسحوبات الشخصية|E|h3
retained|33|الأرباح المرحّلة|E|h3
opening|34|الأرصدة الافتتاحية|E|h3
h4|4|الإيرادات|R||g
income|41|إيرادات الأعمال والمبيعات|R|h4
other_in|42|إيرادات أخرى|R|h4
fa_gain|43|أرباح وخسائر بيع الأصول|R|h4
h5|5|المصروفات|X||g
h51|51|تكلفة الأعمال|X|h5|g
cost|511|مواد وبضاعة منصرفة|X|h51
x_hire|512|مقاولو باطن وعمالة خارجية|X|h51
x_tools|513|عدة وإيجار معدات|X|h51
h52|52|الرواتب وما يخصها|X|h5|g
salary|521|الرواتب والأجور|X|h52
gosi_x|522|حصة الشركة في التأمينات|X|h52
eos_x|523|مكافأة نهاية الخدمة|X|h52
h53|53|المصروفات العمومية والإدارية|X|h5|g
x_rent|531|الإيجار|X|h53
x_fuel|532|وقود ومواصلات|X|h53
x_bills|533|كهرباء ومياه واتصالات|X|h53
x_gov|534|رسوم حكومية وإقامات|X|h53
x_fix|535|صيانة|X|h53
x_bank|536|عمولات بنكية|X|h53
x_other|537|مصروفات متنوعة|X|h53
dep_x|538|مصروف الإهلاك|X|h53`.trim().split('\n').map((l) => { const [key, code, name, type, parent, f] = l.split('|'); return { key, code, name, type, parent: parent || null, head: f === 'g' ? 1 : 0, money: f === 'm' ? 1 : 0 }; });

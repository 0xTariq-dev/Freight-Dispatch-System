import {
  cloneElement,
  createContext,
  isValidElement,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useState,
  type ReactElement,
  type ReactNode,
} from 'react';

export type Locale = 'ar' | 'en';
const localeDirection: Record<Locale, 'rtl' | 'ltr'> = { ar: 'rtl', en: 'ltr' };

const english: Record<string, string> = {
  'قيد الانتظار': 'Pending',
  'في الطريق': 'In transit',
  'تم التسليم': 'Delivered',
  'ملغاة': 'Cancelled',
  'نظرة عامة': 'Overview',
  'الشحنات': 'Shipments',
  'العملاء': 'Clients',
  'المخزون': 'Inventory',
  'الإيصالات': 'Receipts',
  'التقارير': 'Reports',
  'جارٍ تهيئة مساحة العمل': 'Preparing your workspace',
  'تعذر تسجيل الدخول. راجع البيانات وحاول مجدداً.': 'Could not sign in. Check your details and try again.',
  'بيانات غير صالحة': 'Invalid details',
  'اسم المستخدم أو كلمة المرور غير صحيحة': 'Incorrect username or password',
  'غير مصرح': 'Unauthorized',
  'حدث خطأ غير متوقع': 'An unexpected error occurred',
  'مساحة عمليات Global Express': 'Global Express operations workspace',
  'كل يوم، على المسار': 'Every day, on track',
  'عملياتك.': 'Your operations.',
  'تحت السيطرة.': 'Under control.',
  'من أول طلب شحن وحتى إثبات التسليم، مساحة واحدة واضحة لفريقك.': 'From the first shipment request to proof of delivery, one clear workspace for your team.',
  'إدارة الشحن بوضوح': 'Freight management, made clear',
  'مرحباً بعودتك': 'Welcome back',
  'تسجيل الدخول': 'Sign in',
  'أدخل بيانات حسابك للوصول إلى مساحة العمليات.': 'Enter your account details to access your operations workspace.',
  'اسم المستخدم': 'Username',
  'كلمة المرور': 'Password',
  'جارٍ تسجيل الدخول…': 'Signing in…',
  'دخول إلى مساحة العمل': 'Enter workspace',
  'أو': 'or',
  'الدخول عبر حساب Replit': 'Continue with Replit',
  'جلسة آمنة ومحمية': 'Secure, protected session',
  'إدارة يومك من نقطة واحدة': 'Manage your day from one place',
  'مساحة العمل': 'Workspace',
  'إغلاق القائمة': 'Close menu',
  'إغلاق القائمة الجانبية': 'Close navigation',
  'فتح القائمة': 'Open menu',
  'بيانات الشحنة': 'Shipment details',
  'موعد التسليم المتوقع': 'Expected delivery date',
  'فتح التفاصيل الكاملة': 'Open full details',
  'مساحة عمليات موحدة': 'Unified operations workspace',
  'إغلاق التنبيه': 'Dismiss notification',
  'إلغاء': 'Cancel',
  'حذف': 'Delete',
  'جارٍ التحميل': 'Loading',
  'تعذر تحميل البيانات': 'Could not load data',
  'تحقق من الاتصال ثم حاول مرة أخرى.': 'Check your connection and try again.',
  'إعادة المحاولة': 'Try again',
  'عرض الشحنة': 'View shipment',
  'لا توجد بيانات بعد': 'No data yet',
  'ستظهر السجلات هنا عند إضافتها إلى النظام.': 'Records will appear here when they are added.',
  'الصنف': 'Item',
  'الكمية': 'Quantity',
  'سعر الوحدة': 'Unit price',
  'الإجمالي': 'Total',
  'لا توجد أصناف.': 'No items.',
  'ابحث بالاسم أو الرقم': 'Search by name or number',
  'مسح البحث': 'Clear search',
  'بيانات السجل': 'Record details',
  'إغلاق': 'Close',
  'رقم التتبع': 'Tracking number',
  'العميل': 'Client',
  'الوجهة': 'Destination',
  'الحالة': 'Status',
  'القيمة': 'Amount',
  'التاريخ': 'Date',
  'إذا كان إثبات التسليم غير مسجل، أضفه من تفاصيل الشحنة ثم أعد المحاولة.': 'If delivery proof is missing, add it from the shipment details and retry.',
  'تعذر اعتماد التسليم. تحقق من إثبات التسليم ثم أعد المحاولة.': 'Could not mark this delivered. Check the delivery proof and try again.',
  'تعذر تحديث الحالة.': 'Could not update status.',
  'ملخص العمليات': 'Operations overview',
  'صباح الخير، أهلاً بك': 'Good morning, welcome',
  'هذه صورة سريعة لما يجري في عملياتك اليوم.': 'Here is a quick look at today’s operations.',
  'شحنة جديدة': 'New shipment',
  'تعذر تحميل مؤشرات الأعمال.': 'Could not load business metrics.',
  'إجمالي العملاء': 'Total clients',
  'قاعدة العملاء': 'Client directory',
  'إجمالي الشحنات': 'Total shipments',
  'إيراد هذا الشهر': 'Revenue this month',
  'من الشحنات المسلّمة': 'From delivered shipments',
  'إيرادات كلية': 'Total revenue',
  'إجمالي الإيرادات المسجلة': 'All recorded revenue',
  'الأداء المالي': 'Financial performance',
  'الإيرادات الشهرية': 'Monthly revenue',
  'لا توجد بيانات إيرادات لهذه الفترة.': 'No revenue data for this period.',
  '٠': '0',
  'حركة الأسطول': 'Fleet activity',
  'حالة الشحنات': 'Shipment status',
  'عرض الكل': 'View all',
  'قيد التنفيذ': 'In progress',
  'شحنة نشطة الآن': 'active shipments now',
  'شحنة نشطة': 'active shipments',
  'آخر التحديثات': 'Latest updates',
  'أحدث الشحنات': 'Recent shipments',
  'كل الشحنات': 'All shipments',
  'الشحنات الأخيرة': 'Recent shipments',
  'انقر بزر الفأرة الأيمن على أي صف لعرض إجراءاته.': 'Right-click a row to view its actions.',
  'لا توجد شحنات حديثة.': 'No recent shipments.',
  'تعذر التحميل.': 'Could not load data.',
  'تم تحديث بيانات العميل': 'Client details updated',
  'تمت إضافة العميل': 'Client added',
  'تعذر حفظ بيانات العميل': 'Could not save client details',
  'تعذر إضافة العميل': 'Could not add client',
  'تم حذف العميل': 'Client deleted',
  'تعذر حذف العميل': 'Could not delete client',
  'الشركة': 'Company',
  'الهاتف': 'Phone',
  'البريد الإلكتروني': 'Email',
  'العنوان': 'Address',
  'العلاقات التجارية': 'Business relationships',
  'إدارة جهات التواصل وعناوين الاستلام والتسليم.': 'Manage contacts and pickup and delivery addresses.',
  'إضافة عميل': 'Add client',
  'ابحث باسم العميل أو الشركة أو الهاتف': 'Search by client, company, or phone',
  'عميل': 'clients',
  ' client': ' client',
  ' clients': ' clients',
  'دليل العملاء': 'Client directory',
  'لا توجد نتائج مطابقة.': 'No matching results.',
  'تعديل بيانات العميل': 'Edit client',
  'إضافة عميل جديد': 'Add a new client',
  'جارٍ تحميل أحدث بيانات العميل…': 'Loading the latest client details…',
  'اسم العميل': 'Client name',
  'رقم الهاتف': 'Phone number',
  'ملاحظات': 'Notes',
  'جارٍ الحفظ…': 'Saving…',
  'حفظ بيانات العميل': 'Save client',
  'حذف العميل؟': 'Delete client?',
  'العودة إلى العملاء': 'Back to clients',
  'ملف العميل': 'Client profile',
  'تفاصيل التواصل والعنوان المسجل.': 'Contact details and saved address.',
  'معلومات التواصل': 'Contact information',
  'بيانات العميل المسجلة في النظام.': 'Client details saved in the system.',
  'العنوان والملاحظات': 'Address and notes',
  'معلومات مرتبطة بالتعاملات.': 'Information related to transactions.',
  'لا توجد ملاحظات': 'No notes',
  'عام': 'General',
  'قطعة': 'piece',
  'تم تحديث الصنف': 'Item updated',
  'تمت إضافة الصنف': 'Item added',
  'تعذر حفظ الصنف': 'Could not save item',
  'تعذر إضافة الصنف': 'Could not add item',
  'تم حذف الصنف': 'Item deleted',
  'تعذر حذف الصنف': 'Could not delete item',
  'الفئة': 'Category',
  'الوصف': 'Description',
  'الوحدة': 'Unit',
  'الوزن': 'Weight',
  'إدارة المنتجات': 'Product management',
  'كتالوج الأصناف والأسعار والوحدات المستخدمة في الشحنات.': 'Catalog of items, prices, and units used in shipments.',
  'إضافة صنف': 'Add item',
  'ابحث عن صنف أو فئة': 'Search items or categories',
  'صنف': 'items',
  ' item': ' item',
  ' items': ' items',
  'أصناف المخزون': 'Inventory items',
  'لا توجد أصناف مطابقة.': 'No matching items.',
  'تعديل بيانات الصنف': 'Edit item',
  'إضافة صنف للمخزون': 'Add inventory item',
  'جارٍ تحميل أحدث بيانات الصنف…': 'Loading the latest item details…',
  'اسم الصنف': 'Item name',
  'وحدة القياس': 'Unit of measure',
  'الوزن (كجم)': 'Weight (kg)',
  'الأبعاد': 'Dimensions',
  'حفظ الصنف': 'Save item',
  'حذف الصنف؟': 'Delete item?',
  'العودة إلى المخزون': 'Back to inventory',
  'تفاصيل المخزون': 'Inventory details',
  'بيانات الصنف': 'Item details',
  'الوصف والتصنيف المسجلان.': 'Saved description and category.',
  'لا يوجد وصف': 'No description',
  'التسعير والمقاييس': 'Pricing and measurements',
  'القيم المستخدمة عند إنشاء الشحنات.': 'Values used when creating shipments.',
  'اختر عميلاً صالحاً للشحنة': 'Select a valid client for this shipment',
  'اختر صنفاً صالحاً للشحنة': 'Select a valid item for this shipment',
  'تعذر إنشاء الشحنة': 'Could not create shipment',
  'تعذر تحديث حالة الشحنة': 'Could not update shipment status',
  'تم حذف الشحنة': 'Shipment deleted',
  'تعذر حذف الشحنة': 'Could not delete shipment',
  'من': 'From',
  'إلى': 'To',
  'موعد التسليم': 'Delivery date',
  'إدارة النقل': 'Transportation management',
  'تابع حالة الإرسال ومواعيد التسليم وتفاصيل كل رحلة.': 'Track shipment status, delivery dates, and trip details.',
  'إنشاء شحنة': 'Create shipment',
  'إنشاء الشحنة': 'Create shipment',
  'رقم التتبع أو العميل أو العنوان': 'Tracking number, client, or address',
  'تصفية الشحنات حسب الحالة': 'Filter shipments by status',
  'كل الحالات': 'All statuses',
  'شحنة': 'shipments',
  ' shipment': ' shipment',
  ' shipments': ' shipments',
  'سجل الشحنات': 'Shipment register',
  'لا توجد شحنات مطابقة.': 'No matching shipments.',
  'إنشاء شحنة جديدة': 'Create a new shipment',
  'اختر العميل': 'Select a client',
  'اختر الصنف': 'Select an item',
  'عنوان الانطلاق': 'Origin address',
  'عنوان الوجهة': 'Destination address',
  'جارٍ الإنشاء…': 'Creating…',
  'حذف الشحنة؟': 'Delete shipment?',
  'تم تحديث تفاصيل الشحنة': 'Shipment details updated',
  'تعذر تحديث الشحنة': 'Could not update shipment',
  'تم إصدار الإيصال': 'Receipt issued',
  'تعذر إصدار الإيصال': 'Could not issue receipt',
  'العودة إلى الشحنات': 'Back to shipments',
  'تفاصيل الشحنة': 'Shipment details',
  'تعديل التفاصيل': 'Edit details',
  'جارٍ الإصدار…': 'Issuing…',
  'إصدار إيصال': 'Issue receipt',
  'مسار الشحنة': 'Shipment route',
  'حالة الرحلة وعناوين الاستلام والتسليم.': 'Trip status and pickup and delivery addresses.',
  'حالة الشحنة': 'Shipment status',
  'تحديث الحالة': 'Update status',
  'تم تحديث الحالة': 'Status updated',
  'تعذر تحديث الحالة': 'Could not update status',
  'تحديث حالة الشحنة': 'Update shipment status',
  'نقطة الانطلاق': 'Origin',
  'معلومات أساسية': 'Basic information',
  'ملخص الشحنة والتواريخ.': 'Shipment summary and dates.',
  'تاريخ التسليم المتوقع': 'Estimated delivery date',
  'تاريخ التسليم الفعلي': 'Actual delivery date',
  'الأصناف المشحونة': 'Shipped items',
  'إجمالي الشحنة': 'Shipment total',
  'تعديل تفاصيل الشحنة': 'Edit shipment details',
  'حفظ التغييرات': 'Save changes',
  'رقم الإيصال': 'Receipt number',
  'تاريخ الإصدار': 'Issue date',
  'المستندات المالية': 'Financial documents',
  'إصدار إيصالات مرتبطة بالشحنات والرجوع إلى المستندات السابقة.': 'Issue receipts for shipments and review past documents.',
  'إيصال جديد': 'New receipt',
  'إنشاء إيصال من شحنة': 'Create a receipt from a shipment',
  'اختر الشحنة لإصدار إيصال يتضمن تفاصيل العميل والأصناف والقيمة.': 'Choose a shipment to issue a receipt with client, item, and amount details.',
  'الشحنة': 'Shipment',
  'اختر شحنة': 'Select a shipment',
  'إصدار الإيصال': 'Issue receipt',
  'ابحث برقم الإيصال أو العميل': 'Search by receipt number or client',
  'إيصال': 'receipts',
  ' receipt': ' receipt',
  ' receipts': ' receipts',
  'سجل الإيصالات': 'Receipt register',
  'انقر بزر الفأرة الأيمن على أي صف لعرض المستند.': 'Right-click a row to view the document.',
  'لا توجد إيصالات مطابقة.': 'No matching receipts.',
  'العودة إلى الإيصالات': 'Back to receipts',
  'تفاصيل الإيصال': 'Receipt details',
  'طباعة': 'Print',
  'إيصال استلام': 'Payment receipt',
  'مستند مالي صادر بتاريخ ': 'Financial document issued on ',
  'مستند مالي صادر بتاريخ': 'Financial document issued on',
  'مستند مالي': 'Financial document',
  'تفاصيل الأصناف': 'Item details',
  'المجموع الفرعي': 'Subtotal',
  'الضريبة': 'Tax',
  'الإجمالي المستحق': 'Amount due',
  'بدأ تنزيل الملف': 'File download started',
  'تعذر تصدير التقرير. حاول مرة أخرى.': 'Could not export the report. Try again.',
  'بيانات الأعمال': 'Business data',
  'التقارير والتصدير': 'Reports and export',
  'حمّل ملفات Excel للاستخدام في المراجعة والمشاركة.': 'Download Excel files for review and sharing.',
  'تصفية الشحنات': 'Shipment filters',
  'حدد نطاق التقرير': 'Choose report range',
  'من تاريخ': 'From date',
  'إلى تاريخ': 'To date',
  'تقرير الشحنات': 'Shipment report',
  'ملف Excel يتضمن الشحنات ضمن عوامل التصفية المحددة.': 'An Excel file of shipments matching the selected filters.',
  'تصدير الشحنات': 'Export shipments',
  'تقرير العملاء': 'Client report',
  'قائمة العملاء وبيانات التواصل والعناوين.': 'Client list with contact details and addresses.',
  'تصدير العملاء': 'Export clients',
  'جارٍ تجهيز الملف…': 'Preparing file…',
  'ترتيب تصاعدي': 'Sort ascending',
  'ترتيب تنازلي': 'Sort descending',
  'تثبيت العمود في البداية': 'Pin column to start',
  'تثبيت العمود في النهاية': 'Pin column to end',
  'نقل العمود للبداية': 'Move column to start',
  'نقل العمود للنهاية': 'Move column to end',
  'خيارات الأعمدة': 'Column options',
  'إظهار أو إخفاء الأعمدة': 'Show or hide columns',
  'إضافة صف': 'Add row',
  'تثبيت الصف': 'Pin row',
  'إلغاء تثبيت الصف': 'Unpin row',
  'تحديد الصف': 'Select row',
  'تحديد الكل': 'Select all',
  'توسيع الصف': 'Expand row',
  'طي الصف': 'Collapse row',
  'اسحب لإعادة الترتيب': 'Drag to reorder',
  'اسحب الصف لإعادة الترتيب': 'Drag row to reorder',
  'إعادة الترتيب غير متاحة': 'Reordering unavailable',
  'جارٍ تحميل البيانات…': 'Loading data…',
  'لا توجد سجلات': 'No records',
  'تم تحميل جميع السجلات': 'All records loaded',
  'صفوف في الصفحة': 'Rows per page',
  'الصفحة السابقة': 'Previous page',
  'الصفحة التالية': 'Next page',
  'صفحات إضافية': 'More pages',
  'لا توجد نتائج': 'No results',
  'مسح عوامل التصفية': 'Clear filters',
  'لا توجد سجلات مطابقة': 'No matching records',
  'عرض التفاصيل': 'View details',
  'تعديل': 'Edit',
  'انتقال إلى': 'Go to',
  'الانتقال إلى الصفحة': 'Go to page',
  'ترقيم الصفحات': 'Pagination',
  'حساب المستخدم': 'User account',
  'التنقل الرئيسي': 'Primary navigation',
  'طي القائمة الجانبية': 'Collapse sidebar',
  'تثبيت القائمة الجانبية': 'Pin sidebar',
  'Global Express — نظرة عامة': 'Global Express — overview',
  'مركز العمليات': 'Operations center',
  'القائمة الرئيسية': 'Main menu',
  'تسجيل الخروج': 'Sign out',
  'كجم': 'kg',
  'تفعيل الوضع الفاتح': 'Switch to light theme',
  'تفعيل الوضع الداكن': 'Switch to dark theme',
  'واجه هذا الجزء من التطبيق مشكلة. يمكنك المحاولة مرة أخرى.': 'This part of the app ran into a problem. You can try again.',
  'جرّب مرة أخرى': 'Try again',
  'التبديل إلى الإنجليزية': 'Switch to English',
  'التبديل إلى العربية': 'Switch to Arabic',
};

const localizedTextProps = new Set([
  'aria-label',
  'ariaLabel',
  'title',
  'placeholder',
  'alt',
  'label',
  'description',
  'eyebrow',
  'emptyMessage',
  'button',
  'detail',
  'header',
  'current',
]);

let activeLocale: Locale = readStoredLocale();

function readStoredLocale(): Locale {
  if (typeof window === 'undefined') return 'ar';
  try {
    return window.localStorage.getItem('freight-locale') === 'en' ? 'en' : 'ar';
  } catch {
    return 'ar';
  }
}

export function getActiveLocale(): Locale {
  return activeLocale;
}

export function translateText(source: string, locale: Locale = activeLocale): string {
  if (locale === 'ar') return source;
  const leading = source.match(/^\s*/u)?.[0] ?? '';
  const trailing = source.match(/\s*$/u)?.[0] ?? '';
  const text = source.slice(leading.length, source.length - trailing.length || undefined);
  const direct = english[text];
  if (direct) return `${leading}${direct}${trailing}`;

  const deleted = text.match(/^سيتم حذف (العميل|الصنف|الشحنة) «(.+)». لا يمكن التراجع عن هذا الإجراء\.$/u);
  if (deleted) {
    const entity = translateText(deleted[1], locale).toLowerCase();
    return `${leading}This will delete the ${entity} “${deleted[2]}”. This action cannot be undone.${trailing}`;
  }
  const patterns: Array<[RegExp, (match: RegExpMatchArray) => string]> = [
    [/^(.+) شحنة نشطة$/u, match => `${match[1]} active shipment${match[1] === '1' ? '' : 's'}`],
    [/^تم إنشاء الشحنة (.+)$/u, match => `Shipment created: ${match[1]}`],
    [/^تم تحديث الحالة إلى (.+)$/u, match => `Status updated to ${match[1]}`],
    [/^حالة الشحنة (.+)$/u, match => `Shipment status: ${match[1]}`],
    [/^رقم التتبع · (.+)$/u, match => `Tracking number · ${match[1]}`],
    [/^أُنشئت في (.+)$/u, match => `Created on ${match[1]}`],
    [/^صدر في (.+)$/u, match => `Issued on ${match[1]}`],
    [/^إيصال رقم (.+)$/u, match => `Receipt ${match[1]}`],
  ];
  for (const [pattern, format] of patterns) {
    const match = text.match(pattern);
    if (match) return `${leading}${format(match)}${trailing}`;
  }
  return source;
}

type LanguageContextValue = {
  locale: Locale;
  direction: 'rtl' | 'ltr';
  setLocale: (locale: Locale) => void;
};

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(() => activeLocale);
  const setLocale = useCallback((next: Locale) => {
    activeLocale = next;
    setLocaleState(next);
    try {
      window.localStorage.setItem('freight-locale', next);
    } catch {
      // Keep the language for this session when storage is unavailable.
    }
  }, []);

  useLayoutEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr';
    document.title = locale === 'ar'
      ? 'Global Express — إدارة الشحن'
      : 'Global Express — Freight Operations';
  }, [locale]);

  const value = useMemo(
    () => ({ locale, direction: localeDirection[locale], setLocale }),
    [locale, setLocale],
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage(): LanguageContextValue {
  const context = useContext(LanguageContext);
  if (!context) throw new Error('useLanguage must be used inside LanguageProvider');
  return context;
}

function localizeNode(node: ReactNode, locale: Locale): ReactNode {
  if (typeof node === 'string') return translateText(node, locale);
  if (Array.isArray(node)) {
    const localized: ReactNode[] = [];
    for (let index = 0; index < node.length; index += 1) {
      const child = node[index];
      if (locale === 'en' && typeof child === 'number' && typeof node[index + 1] === 'string') {
        const following = node[index + 1] as string;
        const countLabel = following.match(/^(\s*)(عميل|صنف|شحنة|إيصال)( نشطة)?(.*)$/u);
        if (countLabel) {
          const [, leading, word, activeShipment, trailing] = countLabel;
          const singular = child === 1;
          const noun = activeShipment ? (singular ? 'active shipment' : 'active shipments')
            : word === 'عميل' ? (singular ? 'client' : 'clients')
            : word === 'صنف' ? (singular ? 'item' : 'items')
              : word === 'شحنة' ? (singular ? 'shipment' : 'shipments')
                : (singular ? 'receipt' : 'receipts');
          localized.push(child, `${leading}${noun}${translateText(trailing, locale)}`);
          index += 1;
          continue;
        }
      }
      const localizedChild = localizeNode(child, locale);
      if (isValidElement(localizedChild) && localizedChild.key == null) {
        localized.push(cloneElement(localizedChild, { key: `localized-child-${index}` }));
      } else {
        localized.push(localizedChild);
      }
    }
    return localized;
  }
  if (!isValidElement(node)) return node;

  const props = { ...(node.props as Record<string, unknown>) };
  if ('children' in props) props.children = localizeNode(props.children as ReactNode, locale);
  for (const [key, value] of Object.entries(props)) {
    if (key === 'children') continue;
    if (typeof value === 'string' && localizedTextProps.has(key)) {
      props[key] = translateText(value, locale);
    } else if (Array.isArray(value) || isValidElement(value)) {
      props[key] = localizeNode(value as ReactNode, locale);
    }
  }
  return cloneElement(node as ReactElement<Record<string, unknown>>, props);
}

export function LocalizedTree({ children }: { children: ReactNode }) {
  const { locale } = useLanguage();
  return <>{localizeNode(children, locale)}</>;
}

export function formatMoney(amount: number | undefined, locale: Locale = activeLocale, includeCurrency = false): string {
  const value = amount ?? 0;
  if (locale === 'ar') {
    const formatted = new Intl.NumberFormat('ar-EG', { maximumFractionDigits: 2 }).format(value);
    return includeCurrency ? `${formatted} (ج.م)` : formatted;
  }
  return new Intl.NumberFormat('en-US', includeCurrency ? {
    style: 'currency',
    currency: 'EGP',
    maximumFractionDigits: 2,
  } : {
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatDate(value: string | undefined, locale: Locale = activeLocale): string {
  if (!value) return '—';
  return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG' : 'en-US', { dateStyle: 'medium' }).format(new Date(value));
}

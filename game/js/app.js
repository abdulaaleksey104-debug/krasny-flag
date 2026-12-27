/*
 * «КРАСНЫЙ ФЛАГ» — движок прототипа (vanilla JS, без зависимостей).
 * Данные дел: js/data-cases.js (window.RF_CASES).
 * Схема и инструкция по продолжению: ../HANDOFF_FOR_AI.md
 */
(function () {
  "use strict";

  var CASES = (Array.isArray(window.RF_CASES) ? window.RF_CASES.slice() : []).sort(function (a, b) {
    return (a.order || 0) - (b.order || 0);
  });

  var STORAGE_KEY = "redflag_save_v1";
  var TAB_DEFS = [
    { key: "client", label: "Клиент" },
    { key: "operations", label: "Операции" },
    { key: "documents", label: "Документы" },
    { key: "news", label: "Пресса" }
  ];
  var VERDICT_LABELS = {
    best: "Верное решение",
    ok: "Допустимо, но не оптимально",
    bad: "Ошибочное решение"
  };
  var RANKS = [
    { min: 90, code: "S", label: "Старший аналитик" },
    { min: 75, code: "A", label: "Надёжный сотрудник" },
    { min: 60, code: "B", label: "Стажёр под присмотром" },
    { min: 0, code: "C", label: "Нужно переобучение" }
  ];
  // Значки (v0.3, расширено в v0.6). points — опыт (XP) за значок.
  // test получает объект сохранения, чтобы работать и при загрузке старого прогресса.
  var ACHIEVEMENTS = [
    { id: "first_deal", label: "Первое дело", points: 50, desc: "Засчитать первое дело журнала", test: function (s) { return passedCountFor(s) >= 1; } },
    { id: "clean", label: "Без ложных тревог", points: 75, desc: "Засчитать дело без единой ложной тревоги", test: function (s) { return anyResult(s, function (r) { return r.passed && r.wrong.length === 0; }); } },
    { id: "perfect", label: "Сто из ста", points: 100, desc: "Получить 100 баллов за дело", test: function (s) { return anyResult(s, function (r) { return r.score === 100; }); } },
    { id: "s_rank", label: "Уровень S", points: 100, desc: "Получить ранг «Старший аналитик»", test: function (s) { return anyResult(s, function (r) { return r.rankCode === "S"; }); } },
    { id: "half", label: "Экватор", points: 150, desc: "Засчитать половину дел журнала", test: function (s) { return passedCountFor(s) >= Math.ceil(CASES.length / 2); } },
    { id: "all_done", label: "Смена закрыта", points: 300, desc: "Засчитать все дела журнала", test: function (s) { return passedCountFor(s) >= CASES.length; } },
    { id: "flags10", label: "Сигнал пойман", points: 50, desc: "Найти 10 красных флагов", test: function (s) { return totalCorrectFlagsFor(s) >= 10; } },
    { id: "flags30", label: "Острый глаз", points: 100, desc: "Найти 30 красных флагов", test: function (s) { return totalCorrectFlagsFor(s) >= 30; } },
    { id: "best5", label: "Твёрдая рука", points: 120, desc: "Выбрать верное решение в пяти делах", test: function (s) { return countBestFor(s) >= 5; } },
    { id: "universal", label: "Универсал", points: 150, desc: "Засчитать дела всех четырёх уровней сложности", test: function (s) { return coversAllDifficulty(s); } }
  ];
  // Задания смены (v0.6): конкретные цели, за которые начисляется опыт (XP).
  var TASKS = [
    { id: "task_first_day", label: "Первый день в банке", points: 50, desc: "Засчитать дело 001 «Первый день»", test: function (s) { return !!(s.results && s.results.prologue && s.results.prologue.passed); } },
    { id: "task_clean", label: "Чистый анализ", points: 75, desc: "Засчитать любое дело без ложных тревог", test: function (s) { return anyResult(s, function (r) { return r.passed && r.wrong.length === 0; }); } },
    { id: "task_flags5", label: "Первые пять сигналов", points: 50, desc: "Найти 5 красных флагов", test: function (s) { return totalCorrectFlagsFor(s) >= 5; } },
    { id: "task_flags15", label: "Пятью пятнадцать", points: 100, desc: "Найти 15 красных флагов", test: function (s) { return totalCorrectFlagsFor(s) >= 15; } },
    { id: "task_flags30", label: "Тридцать сигналов", points: 150, desc: "Найти 30 красных флагов", test: function (s) { return totalCorrectFlagsFor(s) >= 30; } },
    { id: "task_best3", label: "Точный приговор", points: 100, desc: "Выбрать верное решение в трёх делах", test: function (s) { return countBestFor(s) >= 3; } },
    { id: "task_three", label: "Три дела подряд", points: 100, desc: "Засчитать три дела журнала", test: function (s) { return passedCountFor(s) >= 3; } },
    { id: "task_half", label: "Половина смены", points: 150, desc: "Засчитать пять дел журнала", test: function (s) { return passedCountFor(s) >= Math.ceil(CASES.length / 2); } },
    { id: "task_accuracy", label: "Высокая точность", points: 120, desc: "Средний балл ≥ 80 при двух и более разобранных делах", test: function (s) { var v = resultScoresFor(s); return v.length >= 2 && (v.reduce(function (a, b) { return a + b; }, 0) / v.length) >= 80; } },
    { id: "task_all", label: "Смена закрыта", points: 300, desc: "Засчитать все дела журнала", test: function (s) { return passedCountFor(s) >= CASES.length; } }
  ];
  // Карьерная лестница банка «Меридиан» (v0.6). Порог — суммарный опыт (XP).
  var GRADES = [
    { min: 0, label: "Стажёр" },
    { min: 150, label: "Младший аналитик" },
    { min: 400, label: "Аналитик" },
    { min: 800, label: "Старший аналитик" },
    { min: 1300, label: "Ведущий аналитик" },
    { min: 2000, label: "Начальник смены" },
    { min: 3000, label: "Руководитель мониторинга" }
  ];
  // Уровни сложности (v0.8): меняют штраф за ложную тревогу и доступ к подсказке наставника.
  var DIFFICULTY = {
    easy: { key: "easy", label: "Стажёр", penalty: 2, hint: "expanded", note: "Ложная тревога: −2 балла · подсказка наставника раскрыта" },
    standard: { key: "standard", label: "Аналитик", penalty: 5, hint: "normal", note: "Ложная тревога: −5 баллов · классические правила" },
    hard: { key: "hard", label: "Эксперт", penalty: 8, hint: "hidden", note: "Ложная тревога: −8 баллов · подсказка наставника скрыта" }
  };
  var DIFFICULTY_ORDER = ["easy", "standard", "hard"];
  // Справочник терминов (v0.7): база знаний для погружения в финансовый мониторинг.
  var GLOSSARY = [
    { id: "podft", term: "ПОД/ФТ", group: "Комплаенс и ПОД/ФТ", text: "Противодействие легализации (отмыванию) доходов, полученных преступным путём, и финансированию терроризма. Направление банковского контроля за операциями клиентов.", caseRef: "Встречается в каждом деле" },
    { id: "compliance", term: "Комплаенс", group: "Комплаенс и ПОД/ФТ", text: "Функция контроля соответствия операций и процессов банка требованиям закона, регулятора и внутренним правилам.", caseRef: "Ваш отдел — часть департамента комплаенс" },
    { id: "law115", term: "115-ФЗ", group: "Комплаенс и ПОД/ФТ", text: "Федеральный закон № 115-ФЗ «О противодействии легализации (отмыванию) доходов, полученных преступным путём, и финансированию терроризма» — основной закон для финансового мониторинга в России.", caseRef: "Основа дел 001 и 002; проверяйте действующую редакцию" },
    { id: "obkaz", term: "Обязательный контроль", group: "Комплаенс и ПОД/ФТ", text: "Операции и сделки, подлежащие обязательному контролю по закону. В учебных делах встречается порог 1 000 000 ₽; актуальные пороги и сроки проверяйте по действующей редакции закона.", caseRef: "Дело 001 «Первый день»" },
    { id: "kyc", term: "KYC — «знай своего клиента»", group: "Комплаенс и ПОД/ФТ", text: "Идентификация клиента и понимание его бизнеса: кто владеет компанией, откуда деньги, зачем нужен счёт. Без KYC банк не знает своего клиента.", caseRef: "Дела 001, 006" },
    { id: "edd", term: "EDD — усиленная проверка", group: "Комплаенс и ПОД/ФТ", text: "Enhanced Due Diligence — углублённая проверка клиента с повышенным риском: источники средств, конечные владельцы, экономический смысл операций, связи с публично значимыми лицами.", caseRef: "Дела 002, 006" },
    { id: "pep", term: "PEP — публично значимое лицо", group: "Клиенты и владельцы", text: "Чиновник, руководитель госкомпании или связанное с ним лицо. Операции таких клиентов требуют усиленного внимания и проверки источников средств.", caseRef: "Дела 006, 007" },
    { id: "beneficiary", term: "Бенефициарный владелец", group: "Клиенты и владельцы", text: "Физическое лицо, которое в конечном счёте владеет компанией или контролирует её — даже если в документах указан другой директор.", caseRef: "Дело 006 «Бумажный владелец»" },
    { id: "nominal", term: "Номинальный директор", group: "Клиенты и владельцы", text: "Лицо, оформленное на бумаге, но не принимающее реальных решений. Признак сокрытия настоящего владельца и повышенного риска.", caseRef: "Дела 002, 006" },
    { id: "related", term: "Связанные стороны", group: "Клиенты и владельцы", text: "Компании и люди, способные влиять на организацию или зависящие от неё. Сделки с ними проверяют на конфликт интересов и вывод средств.", caseRef: "Дело 007 «Фонд без школ»" },
    { id: "shell", term: "Компания-оболочка", group: "Схемы и риски", text: "Фирма без реальной деятельности, созданная для транзита денег или придания видимости сделки. Часто меняет директоров и не имеет сотрудников.", caseRef: "Дело 002 «Тихий транзит»" },
    { id: "transit", term: "Транзитные операции", group: "Схемы и риски", text: "Движение денег через счёт по схеме «вход — быстрый выход» без понятного экономического смысла: минимальный остаток, несоответствие оборотов бизнесу.", caseRef: "Дела 002, 008" },
    { id: "splitting", term: "Дробление платежей", group: "Схемы и риски", text: "Разбивка крупной суммы на несколько мелких платежей, чтобы обойти порог контроля или не привлечь внимания. Оценивается вся совокупность операций.", caseRef: "Дело 001 «Первый день»" },
    { id: "dropper", term: "Дропперство", group: "Схемы и риски", text: "Использование чужих счетов и карт для вывода преступных денег. Дропперов часто вовлекают за небольшое вознаграждение; банк видит поток мелких переводов от многих людей.", caseRef: "Дело 008 «Свидание с инвестицией»" },
    { id: "pig", term: "Романтические инвестиции", group: "Схемы и риски", text: "Pig butchering — мошенничество, при котором жертву знакомят онлайн и под видом выгодных инвестиций заставляют переводить деньги на счета дропперов, иногда в кредит.", caseRef: "Дело 008" },
    { id: "deepfake", term: "Deepfake", group: "Схемы и риски", text: "Поддельное видео или аудио с голосом и лицом руководителя. Защита — подтвердить любое изменение реквизитов или срочный платёж по независимому каналу связи.", caseRef: "Дело 005 «Голос директора»" },
    { id: "offshore", term: "Офшор", group: "Схемы и риски", text: "Юрисдикция с льготным режимом для компаний. Сама по себе не запрещена, но непрозрачность владения и цепочки посредников — фактор риска.", caseRef: "Дело 006" },
    { id: "sanctions", term: "Санкционный риск", group: "Схемы и риски", text: "Риск операций с подсанкционными лицами и товарами. Проверяют конечного получателя, реальность поставки и цену; посредник-«прокладка» и реэкспорт — типичные признаки обхода.", caseRef: "Дело 009 «Северный маршрут»" },
    { id: "reexport", term: "Реэкспорт", group: "Схемы и риски", text: "Поставка товара через третью страну. Может использоваться для скрытия конечного получателя и обхода ограничений.", caseRef: "Дело 009" },
    { id: "falsification", term: "Фальсификация отчётности", group: "Схемы и риски", text: "Искажение финансовых показателей ради кредита или инвестиций. Признаки — прибыль есть, а денежного потока нет; выручка не подтверждается контрагентами.", caseRef: "Дело 003 «Отчёт без выручки»" },
    { id: "crypto", term: "Криптобиржа и средства клиентов", group: "Схемы и риски", text: "Площадка для торговли криптоактивами. Риски — хранение средств клиентов на связанных кошельках, собственный токен, отсутствие независимого аудита и совета.", caseRef: "Дело 004 «Крипто-фантом»" },
    { id: "subsidy", term: "Бюджетная субсидия", group: "Банковские процессы", text: "Целевые государственные деньги. Хищение выявляют по фиктивным получателям, расхождению численности сотрудников и быстрому выводу суммы на связанные фирмы.", caseRef: "Дело 010 «Мёртвые души»" },
    { id: "suspicious", term: "Подозрительная операция", group: "Банковские процессы", text: "Операция с признаками отмывания или мошенничества. Банк направляет сведения в уполномоченный орган (Росфинмониторинг) и при необходимости ограничивает операции.", caseRef: "Встречается в решениях дел" },
    { id: "credit", term: "Кредитный комитет", group: "Банковские процессы", text: "Коллегиальный орган банка, который принимает решение о выдаче кредита. Заключение финансового мониторинга — один из ключевых документов для комитета.", caseRef: "Дела 003, 006" }
  ];

  // Внутренняя почта банка (v0.7): письма открываются по мере продвижения по смене.
  var MAIL = [
    {
      id: "welcome", from: "Анна Верещагина", role: "Начальник отдела финансового мониторинга",
      subject: "С добрым утром! Ваш первый день в банке", date: "12 января 2027, 08:40",
      test: function () { return true; },
      preview: "Добро пожаловать в команду! Сегодня ваше первое дело…",
      body: [
        "Добро пожаловать в отдел финансового мониторинга банка «Меридиан»!",
        "Вы — стажёр комплаенса. Ваша работа — читать факты, замечать несоответствия и принимать решения, от которых зависят чужие деньги. С первого дня никто не ждёт от вас идеальных ответов: ошибаться можно, важно разбирать ошибки.",
        "Начните с журнала дел: первое дело уже у вас на столе. В каждом деле четыре вкладки — клиент, операции, документы и пресса. Отмечайте только то, что действительно настораживает: за нейтральные факты, отмеченные как флаг, снижаются баллы.",
        "Полезное на первое время: «Справочник терминов» в шапке, «Подсказка наставника» внутри дела и раздел «Развитие» — там растут ваш опыт, грейд и навыки. Удачной смены!"
      ]
    },
    {
      id: "it", from: "Сергей Ковалёв", role: "IT-поддержка банка",
      subject: "Как продолжить смену на телефоне", date: "12 января 2027, 08:55",
      test: function () { return true; },
      preview: "Прогресс хранится на устройстве — вот как его перенести…",
      body: [
        "Прогресс, аккаунт и опыт хранятся только на том устройстве, где вы играете. Это удобно и безопасно, но чтобы продолжить смену на iPhone или Android, прогресс нужно перенести.",
        "Откройте «Перенос на телефон» (с титульного экрана, из журнала дел или из «Развития»), скопируйте код вида RF1.… и вставьте его в игре на телефоне. Лучшие результаты, значки, задания и аккаунт объединятся.",
        "Код содержит ваши результаты — не публикуйте его в открытых чатах."
      ]
    },
    {
      id: "first", from: "Анна Верещагина", role: "Начальник отдела финансового мониторинга",
      subject: "Первое дело — есть результат", date: "13 января 2027, 09:10",
      test: function (s) { return passedCountFor(s) >= 1; },
      preview: "Посмотрела ваше первое дело — для стажёра это уверенный старт…",
      body: [
        "Посмотрела ваше первое дело в журнале — для стажёра это уверенный старт.",
        "Обратите внимание: в каждом деле есть нейтральные факты. Они могут выглядеть необычно, но сами по себе не являются красным флагом. Отмечать их не нужно: за ложную тревогу снижаются баллы и падает точность в разделе «Развитие».",
        "Дальше будет сложнее: больше документов, больше ролей и меньше очевидных подсказок. Держите под рукой «Справочник терминов»."
      ]
    },
    {
      id: "accuracy", from: "Дмитрий Соколов", role: "Старший аналитик",
      subject: "Памятка: как не утонуть в фактах", date: "1 апреля 2027, 10:05",
      test: function (s) { return passedCountFor(s) >= 3; },
      preview: "Три дела — уже неплохо. Поделюсь тем, что помогает мне на смене…",
      body: [
        "Три дела — уже неплохо. Поделюсь тем, что помогает мне на смене.",
        "1. Не отмечайте факт только потому, что он «странный». Спросите себя: какой признак риска в нём есть и что он доказывает?",
        "2. Смотрите на совокупность: сумма, частота, контрагент, владелец и документы должны складываться в одну картину. Один факт часто безобиден, а вместе — красный флаг.",
        "3. Возвращайтесь к вкладкам: красные флаги часто прячутся в переписке и документах, а не только в операциях."
      ]
    },
    {
      id: "control", from: "Ирина Лебедева", role: "Служба внутреннего контроля",
      subject: "Плановый обзор: усиленная проверка", date: "1 сентября 2027, 14:20",
      test: function (s) { return passedCountFor(s) >= 5; },
      preview: "Напоминаем: при повышенном риске клиента банк применяет EDD…",
      body: [
        "По плану внутреннего контроля напоминаем: при повышенном риске клиента банк применяет усиленную проверку (EDD).",
        "Проверяйте конечного бенефициара, источники средств, экономический смысл операций и связи с публично значимыми лицами. Решение должно опираться на факты, а не на статус клиента.",
        "В «Справочнике терминов» есть определения EDD, PEP, бенефициарного владельца и транзитных операций — используйте их в своих обоснованиях."
      ]
    },
    {
      id: "final", from: "Анна Верещагина", role: "Начальник отдела финансового мониторинга",
      subject: "Смена закрыта: итоги", date: "15 ноября 2028, 18:00",
      test: function (s) { return passedCountFor(s) >= CASES.length; },
      preview: "Все десять дел журнала закрыты — поздравляю!",
      body: [
        "Все десять дел журнала закрыты — поздравляю!",
        "Вы прошли путь от стажёра до специалиста, который видит схемы за отдельными операциями: дробление, транзит, оболочки, фальсификацию отчётности, дропперство и обход санкций.",
        "Загляните в «Развитие»: там ваши навыки, задания и достижения. Дела можно переигрывать ради лучшего результата, а знания пригодятся в реальной работе — проверяйте действующие нормы и не останавливайтесь в учёбе."
      ]
    }
  ];

  // Структура банка «Меридиан» (v0.7): кто за что отвечает.
  var ORG = [
    { name: "Правление банка", role: "Стратегия, риски и лимиты", note: "Утверждает политику и лимиты, получает сводку по рискам." },
    { name: "Департамент комплаенс", role: "Законность и правила", note: "Объединяет финансовый мониторинг, санкционный контроль и противодействие коррупции." },
    { name: "Отдел финансового мониторинга", role: "Ваше подразделение", note: "Выявляет операции с признаками отмывания и мошенничества, готовит решения.", current: true },
    { name: "Служба внутреннего контроля", role: "Независимая проверка", note: "Проверяет качество решений и процессов, даёт замечания подразделениям." },
    { name: "Кредитный департамент", role: "Кредиты и залоги", note: "Готовит кредитные заключения; решение принимает кредитный комитет." },
    { name: "Операционное подразделение", role: "Платежи и счета", note: "Исполняет платежи, ведёт счета и документы клиентов." },
    { name: "IT и информационная безопасность", role: "Данные и доступы", note: "Отвечает за системы банка, защиту данных и доступ сотрудников." }
  ];

  // Карточки знаний (v0.8): открываются после разбора дела. Что произошло, почему это произошло
  // с точки зрения экономики, как распознать и куда смотреть дальше. Ссылки — только на официальные сайты.
  var KNOWLEDGE = [
    {
      id: "prologue", caseId: "prologue", title: "Дробление платежей и порог контроля",
      what: "Клиент разбивает крупную сумму на несколько платежей чуть ниже порога обязательного контроля, чтобы не привлечь внимания банка.",
      cause: "Порог контроля создаёт стимул дробить сумму: клиенту кажется, что мелкие платежи «не видны». Экономика здесь простая — экономия на внимании банка. Но контроль оценивает совокупность операций и их смысл, а не один платёж: банк смотрит на регулярность, получателя и источник средств.",
      signs: ["несколько платежей близко к порогу за короткий срок", "один и тот же получатель или контрагент", "операции не соответствуют профилю клиента", "дробление появилось после вопроса банка об источнике средств"],
      terms: ["obkaz", "splitting", "law115", "podft"],
      links: [
        { label: "Банк России", url: "https://www.cbr.ru/" },
        { label: "Росфинмониторинг", url: "https://www.fedsfm.ru/" },
        { label: "Портал правовой информации", url: "http://pravo.gov.ru/" }
      ]
    },
    {
      id: "transit", caseId: "transit", title: "Транзит через оболочки: почему это выгодно",
      what: "Через счёт компании-оболочки проходят большие суммы: деньги входят и почти сразу уходят дальше, а реальный владелец спрятан за директором-номиналом.",
      cause: "За быстрый транзит платят комиссию, а полноценная проверка нерезидентов и цепочки владельцев стоит дорого. Если банк зарабатывает на потоке, а контроль отстаёт, оболочки и номиналы скрывают бенефициара. Реальный пример — Danske Bank: эстонское подразделение пропустило огромный поток нерезидентов, и регуляторы усилили требования к EDD.",
      signs: ["оборот в разы больше заявленного бизнеса", "90%+ поступлений уходит в тот же день", "цепочка офшоров и номинальных директоров", "нет офиса, сотрудников и понятных контрагентов"],
      terms: ["shell", "transit", "nominal", "edd", "kyc"],
      links: [
        { label: "FATF", url: "https://www.fatf-gafi.org/" },
        { label: "Банк России", url: "https://www.cbr.ru/" },
        { label: "FinCEN (США)", url: "https://www.fincen.gov/" },
        { label: "Danish FSA", url: "https://www.fsa.dk/" }
      ]
    },
    {
      id: "payline", caseId: "payline", title: "Фальсификация отчётности: рост на бумаге",
      what: "Компания показывает многомиллионную выручку и прибыль, но деньги на счетах не подтверждаются, а независимая проверка откладывается.",
      cause: "Инвесторам и кредиторам нужен рост, и его можно нарисовать: прибыль есть в отчёте, а денежного потока нет. Экономика схемы держится на доверии к «крупному инвестору» и «лицензии», пока кто-то не сверит выручку с поступлениями. Реальный пример — Wirecard: аудиторы и регулятор слишком долго верили отчётности.",
      signs: ["прибыль растёт, а денежный поток слабый", "выручка зависит от непрозрачных партнёров", "«трастовый счёт» вместо подтверждения денег", "отказ от независимой проверки"],
      terms: ["falsification", "credit"],
      links: [
        { label: "BaFin (Германия)", url: "https://www.bafin.de/EN/" },
        { label: "SEC (США)", url: "https://www.sec.gov/" },
        { label: "EBA (Евросоюз)", url: "https://www.eba.europa.eu/" }
      ]
    },
    {
      id: "crypto", caseId: "crypto", title: "Криптобиржа: где на самом деле деньги клиентов",
      what: "Криптобиржа держит средства клиентов на счетах связанных компаний и поддерживает цену собственного токена.",
      cause: "Биржа зарабатывает на обороте и доверии клиентов. Если деньги клиентов не отделены, а связанный маркетмейкер покупает собственный токен, при падении рынка «кастодия» превращается в дыру. Экономика риска: высокая доходность и свой токен маскируют отсутствие независимого аудита. Реальный пример — крах FTX в 2022 году.",
      signs: ["средства клиентов на счетах связанных фирм", "собственный токен и аффилированный маркетмейкер", "нестандартный аудит и непрозрачная структура", "обещания доходности выше рынка"],
      terms: ["crypto", "edd"],
      links: [
        { label: "SEC (США)", url: "https://www.sec.gov/" },
        { label: "CFTC (США)", url: "https://www.cftc.gov/" },
        { label: "Минюст США", url: "https://www.justice.gov/" },
        { label: "FATF", url: "https://www.fatf-gafi.org/" }
      ]
    },
    {
      id: "deepfake", caseId: "deepfake", title: "Deepfake-звонок: почему видео больше не пароль",
      what: "Сотрудник получает видеозвонок от «финансового директора» и срочно переводит крупную сумму — видео и голос подделаны.",
      cause: "Подделать голос и лицо теперь дёшево, а несанкционированный перевод стоит миллионов. Внутренние процедуры часто держатся на личном доверии к руководителю, но видео больше не удостоверяет личность. Экономика мошенничества: дешёвая подделка + срочность + давление = обход регламента. Реальный пример — дело Arup (2024).",
      signs: ["срочность и давление сроком", "необычный канал: видео, мессенджер, личный номер", "новые реквизиты или «конфиденциальная сделка»", "просьба не звонить и не проверять по обычному каналу"],
      terms: ["deepfake", "suspicious"],
      links: [
        { label: "Полиция Гонконга", url: "https://www.police.gov.hk/" },
        { label: "Интерпол", url: "https://www.interpol.int/" },
        { label: "FinCEN (США)", url: "https://www.fincen.gov/" }
      ]
    },
    {
      id: "offshore", caseId: "offshore", title: "Бенефициар за офшором: почему банк обязан его знать",
      what: "За компанией-заёмщиком стоит цепочка офшоров и номинальных директоров, а настоящий владелец не раскрывается.",
      cause: "Офшоры сами по себе не запрещены: они дают нейтральные налоги и конфиденциальность. Проблема — сокрытие бенефициара: банк не может оценить риск, если владелец прячется за номиналами. Реальный пример — Panama Papers (2016): утечка документов юрфирмы показала, как офшорные цепочки скрывали реальных собственников.",
      signs: ["директор-номинал без опыта и полномочий", "владельцы в юрисдикциях с непрозрачными реестрами", "цепочки компаний без адресов и отчётности", "отказ раскрыть конечного владельца"],
      terms: ["offshore", "beneficiary", "nominal", "pep"],
      links: [
        { label: "ICIJ (расследования)", url: "https://www.icij.org/" },
        { label: "FATF", url: "https://www.fatf-gafi.org/" },
        { label: "ФНС России", url: "https://www.nalog.gov.ru/" },
        { label: "Банк России", url: "https://www.cbr.ru/" }
      ]
    },
    {
      id: "fund", caseId: "fund", title: "Госфонд и связанные стороны: статус не защищает",
      what: "Государственный фонд занимает миллиарды под крупный проект, но деньги уходят связанным компаниям и посредникам.",
      cause: "Государственный статус и письмо министерства снижают подозрительность, но не заменяют проверку. Экономика схемы: актив можно оценить завышенно, а разницу вывести через комиссии «прокладкам». Связанные стороны делают цепочку непрозрачной. Реальный пример — 1MDB (2018).",
      signs: ["крупное размещение под непонятный актив", "сделки со связанными сторонами", "комиссии посредникам без обоснования", "заявленные расходы не подтверждаются"],
      terms: ["related", "offshore", "edd"],
      links: [
        { label: "Минюст США", url: "https://www.justice.gov/" },
        { label: "Антикоррупционная комиссия Малайзии", url: "https://www.sprm.gov.my/" },
        { label: "FATF", url: "https://www.fatf-gafi.org/" }
      ]
    },
    {
      id: "pig", caseId: "pig", title: "Дропперы и «романтические инвестиции»: экономика обмана",
      what: "На счёт ИП идут мелкие переводы от сотен людей, включая пенсионеров, — так выводят деньги жертв мошенничества.",
      cause: "Доход от одной жертвы в десятки раз выше затрат на переписку и колл-центр, поэтому «романтические инвестиции» стали массовой схемой. Счета дропперов распределяют поток мелких переводов, чтобы не было одного крупного получателя. Банк видит совокупность переводов от многих физлиц и может остановить вывод.",
      signs: ["много мелких переводов от физлиц на счёт ИП", "среди плательщиков пенсионеры и уязвимые клиенты", "быстрый вывод на карты и снятие наличных", "пометки «инвестиции», «брокер», «крипта»"],
      terms: ["dropper", "pig", "transit"],
      links: [
        { label: "FinCEN (США)", url: "https://www.fincen.gov/" },
        { label: "FBI IC3", url: "https://www.ic3.gov/" },
        { label: "Интерпол", url: "https://www.interpol.int/" },
        { label: "Банк России", url: "https://www.cbr.ru/" }
      ]
    },
    {
      id: "sanctions", caseId: "sanctions", title: "Реэкспорт и санкции: почему выгодны посредники",
      what: "Товар идёт через третьи страны и посредников, а банк просят провести платёж, не видя конечного получателя.",
      cause: "Ограничения меняют экономику: товар становится дефицитным, растут цена и посредническая маржа. Появляются «прокладки», завышенные цены и запутанные маршруты. Банк платит за риск, если не видит конечного потребителя и реальность поставки. Проверяют конечного получателя, маршрут, цену и документы о грузе.",
      signs: ["посредник без склада и персонала", "маршрут через несколько стран и перевалок", "цена в разы выше рынка", "товары двойного назначения и несоответствие документов"],
      terms: ["sanctions", "reexport"],
      links: [
        { label: "FATF", url: "https://www.fatf-gafi.org/" },
        { label: "BIS (США)", url: "https://www.bis.doc.gov/" },
        { label: "EU Sanctions Map", url: "https://www.sanctionsmap.eu/" },
        { label: "Банк России", url: "https://www.cbr.ru/" }
      ]
    },
    {
      id: "subsidy", caseId: "subsidy", title: "Субсидии и «мёртвые души»: целевые деньги под контролем",
      what: "Компания получает бюджетную субсидию на зарплату сотрудников, но указанные работники фиктивны, а деньги быстро уходят на связанные фирмы.",
      cause: "Субсидия — целевые деньги, а контроль часто идёт по документам, а не по факту. Экономика схемы: заявить лишних «сотрудников», получить выплату и сразу вывести её. Банк замечает расхождение численности, отсутствие зарплатных выплат и быстрый вывод почти всей суммы.",
      signs: ["субсидия приходит и почти сразу уходит", "численность не подтверждается выплатами", "получатели связаны с директором", "нет закупок и расходов по бизнес-плану"],
      terms: ["subsidy", "suspicious"],
      links: [
        { label: "Минэкономразвития России", url: "https://www.economy.gov.ru/" },
        { label: "Корпорация МСП", url: "https://corpmsp.ru/" },
        { label: "ФНС России", url: "https://www.nalog.gov.ru/" },
        { label: "Росфинмониторинг", url: "https://www.fedsfm.ru/" }
      ]
    }
  ];
  function glossaryById(id) {
    for (var i = 0; i < GLOSSARY.length; i++) if (GLOSSARY[i].id === id) return GLOSSARY[i];
    return null;
  }
  function knowledgeCardFor(caseId) {
    for (var i = 0; i < KNOWLEDGE.length; i++) if (KNOWLEDGE[i].caseId === caseId) return KNOWLEDGE[i];
    return null;
  }
  function knowledgeUnlockedFor(s) {
    return KNOWLEDGE.filter(function (k) { return !!(s && s.results && s.results[k.caseId]); });
  }
  function difficultyKey() {
    var k = save && save.settings ? save.settings.difficulty : "standard";
    return DIFFICULTY[k] ? k : "standard";
  }
  function difficultyCfg() {
    return DIFFICULTY[difficultyKey()];
  }

  function passedCountFor(s) {
    return CASES.filter(function (c) { return !!(s && s.results && s.results[c.id] && s.results[c.id].passed); }).length;
  }
  function anyResult(s, fn) {
    var r = (s && s.results) ? s.results : {};
    return Object.keys(r).some(function (id) { return fn(r[id]); });
  }
  function resultScoresFor(s) {
    var r = (s && s.results) ? s.results : {};
    return Object.keys(r).map(function (id) { return r[id].score; }).filter(function (v) { return typeof v === "number"; });
  }
  function totalCorrectFlagsFor(s) {
    var r = (s && s.results) ? s.results : {};
    return Object.keys(r).reduce(function (n, id) {
      return n + ((r[id].correct && r[id].correct.length) || 0);
    }, 0);
  }
  function countBestFor(s) {
    var r = (s && s.results) ? s.results : {};
    return Object.keys(r).filter(function (id) { return r[id].verdict === "best"; }).length;
  }
  function coversAllDifficulty(s) {
    var need = {};
    CASES.forEach(function (c) { need[c.difficulty] = false; });
    CASES.forEach(function (c) {
      var r = s && s.results ? s.results[c.id] : null;
      if (r && r.passed) need[c.difficulty] = true;
    });
    return Object.keys(need).length > 0 && Object.keys(need).every(function (k) { return need[k]; });
  }
  function earnedAchievements(s) {
    return ACHIEVEMENTS.filter(function (a) { return a.test(s); });
  }
  function earnedTasks(s) {
    return TASKS.filter(function (t) { return t.test(s); });
  }
  // Опыт (XP): за дела (лучший результат), за значки и за выполненные задания.
  function caseXp(r) {
    if (!r) return 0;
    return r.passed ? 100 + r.score : Math.floor(r.score / 2);
  }
  function xpPartsFor(s) {
    var r = (s && s.results) ? s.results : {};
    var cases = 0, ach = 0, tasks = 0;
    Object.keys(r).forEach(function (id) { cases += caseXp(r[id]); });
    ACHIEVEMENTS.forEach(function (a) { if (s && s.achievements && s.achievements[a.id]) ach += a.points || 0; });
    TASKS.forEach(function (t) { if (s && s.tasks && s.tasks[t.id]) tasks += t.points || 0; });
    return { cases: cases, achievements: ach, tasks: tasks, total: cases + ach + tasks };
  }
  function totalXpFor(s) { return xpPartsFor(s).total; }
  function gradeIndexFor(xp) {
    var idx = 0;
    for (var i = 0; i < GRADES.length; i++) if (xp >= GRADES[i].min) idx = i;
    return idx;
  }
  function gradeInfoFor(xp) {
    var idx = gradeIndexFor(xp);
    var cur = GRADES[idx];
    var next = GRADES[idx + 1] || null;
    var span = next ? next.min - cur.min : 1;
    var pct = next ? Math.round(((xp - cur.min) / span) * 100) : 100;
    return {
      index: idx,
      grade: cur,
      next: next,
      pct: Math.max(0, Math.min(100, pct)),
      toNext: next ? Math.max(0, next.min - xp) : 0
    };
  }
  // Навыки аналитика (v0.6): считаются по лучшим результатам дел.
  function skillStatsFor(s) {
    var r = (s && s.results) ? s.results : {};
    var ids = Object.keys(r);
    var correct = 0, wrong = 0, flagTotal = 0, best = 0, ok = 0, scoreSum = 0;
    ids.forEach(function (id) {
      var x = r[id];
      var c = getCase(id);
      var flags = c ? c.evidence.filter(function (e) { return e.flag; }).length : 0;
      correct += (x.correct && x.correct.length) || 0;
      wrong += (x.wrong && x.wrong.length) || 0;
      flagTotal += flags;
      scoreSum += x.score;
      if (x.verdict === "best") best++;
      else if (x.verdict === "ok") ok++;
    });
    var n = ids.length;
    return {
      n: n,
      attention: flagTotal ? Math.round(Math.min(1, correct / flagTotal) * 100) : 0,
      accuracy: (correct + wrong) ? Math.round((correct / (correct + wrong)) * 100) : 0,
      judgement: n ? Math.round(((best + ok * 0.6) / n) * 100) : 0,
      result: n ? Math.round(scoreSum / n) : 0
    };
  }
  // Почта (v0.7): доступные письма и число непрочитанных.
  function unlockedLettersFor(s) {
    return MAIL.filter(function (m) { return m.test(s); });
  }
  function unreadMailCountFor(s) {
    return unlockedLettersFor(s).filter(function (m) { return !(s && s.mail && s.mail[m.id]); }).length;
  }
  // Следующее дело в работе: первое незасчитанное из открытых.
  function nextOpenCaseFor(s) {
    for (var i = 0; i < CASES.length; i++) {
      var c = CASES[i];
      var r = s && s.results ? s.results[c.id] : null;
      var unlocked = s && Array.isArray(s.unlocked) && s.unlocked.indexOf(c.id) !== -1;
      if (unlocked && !(r && r.passed)) return c;
    }
    return null;
  }
  function noteForCase(s, caseId) {
    return (s && s.notes && typeof s.notes[caseId] === "string") ? s.notes[caseId] : "";
  }
  // Внутренние сноски (термины справочника) и внешние сноски (официальные сайты) для карточек знаний и решений.
  function knowledgeTermsHtml(card) {
    if (!card || !card.terms) return "";
    return card.terms.map(function (tid) {
      var g = glossaryById(tid);
      if (!g) return "";
      return '<button class="ref ref--internal" data-action="open-glossary-term" data-id="' + esc(tid) + '">' + esc(g.term) + '</button>';
    }).join("");
  }
  function knowledgeLinksHtml(card) {
    if (!card || !card.links) return "";
    return card.links.map(function (l) {
      return '<a class="ref ref--external" href="' + esc(l.url) + '" target="_blank" rel="noopener noreferrer">' + esc(l.label) + ' <span class="ref__ext" aria-hidden="true">↗</span></a>';
    }).join("");
  }

  var app = document.getElementById("app");
  if (!app) return;
  if (!CASES.length) {
    app.innerHTML = '<div class="fatal">Не удалось загрузить дела. Проверьте, что файл js/data-cases.js подключён до js/app.js.</div>';
    return;
  }

  // ---------- профили (несколько независимых сохранений) ----------
  var PROFILES_KEY = "redflag_profiles_v1";
  var DEFAULT_PROFILE_ID = "default";
  function storageKeyFor(pid) {
    return pid === DEFAULT_PROFILE_ID ? STORAGE_KEY : (STORAGE_KEY + ":" + pid);
  }
  function readStorageRaw(key) {
    try { return window.localStorage.getItem(key); } catch (e) { return null; }
  }
  function writeStorageRaw(key, value) {
    try { window.localStorage.setItem(key, value); return true; } catch (e) { return false; }
  }
  function profileNameFor(pid) {
    for (var i = 0; i < profilesRegistry.profiles.length; i++) {
      if (profilesRegistry.profiles[i].id === pid) return profilesRegistry.profiles[i].name;
    }
    return "";
  }
  function loadProfilesRegistry() {
    var reg = null;
    try {
      var raw = readStorageRaw(PROFILES_KEY);
      if (raw) {
        var p = JSON.parse(raw);
        if (p && Array.isArray(p.profiles)) {
          var profiles = [];
          p.profiles.forEach(function (x) {
            if (x && typeof x.id === "string" && x.id && typeof x.name === "string") {
              profiles.push({ id: x.id, name: x.name.slice(0, 32), createdAt: typeof x.createdAt === "string" ? x.createdAt : new Date().toISOString() });
            }
          });
          if (profiles.length) {
            reg = { version: 1, activeId: typeof p.activeId === "string" ? p.activeId : DEFAULT_PROFILE_ID, profiles: profiles };
          }
        }
      }
    } catch (e) { reg = null; }
    if (!reg) {
      reg = { version: 1, activeId: DEFAULT_PROFILE_ID, profiles: [] };
    }
    if (!reg.profiles.some(function (x) { return x.id === DEFAULT_PROFILE_ID; })) {
      // Старый прогресс (если был) хранится в legacy-ключе — оставляем его под профилем по умолчанию.
      reg.profiles.unshift({ id: DEFAULT_PROFILE_ID, name: "Основной профиль", createdAt: new Date().toISOString() });
    }
    if (!reg.profiles.some(function (x) { return x.id === reg.activeId; })) {
      reg.activeId = DEFAULT_PROFILE_ID;
    }
    writeStorageRaw(PROFILES_KEY, JSON.stringify(reg));
    return reg;
  }

  var profilesRegistry = loadProfilesRegistry();
  var activeProfileId = profilesRegistry.activeId || DEFAULT_PROFILE_ID;

  // ---------- безопасное хранилище (профиль-зависимое) ----------
  function readStorage() {
    return readStorageRaw(storageKeyFor(activeProfileId));
  }
  function writeStorage(value) {
    return writeStorageRaw(storageKeyFor(activeProfileId), value);
  }
  function defaultSave() {
    return {
      version: 3,
      unlocked: [CASES[0].id],
      results: {},
      drafts: {},
      achievements: {},
      tasks: {},
      notes: {},
      mail: {},
      profile: { name: "", id: "", createdAt: "" },
      settings: { sound: true, difficulty: "standard" }
    };
  }

  // Приводит произвольную запись результата к схеме v0.3: повреждённое сохранение не должно ломать разбор.
  function sanitizeResult(c, rec) {
    if (!c || !rec || typeof rec !== "object") return null;
    var evIds = {};
    c.evidence.forEach(function (e) { evIds[e.id] = true; });
    var optIds = {};
    c.decision.options.forEach(function (o) { optIds[o.id] = true; });
    function ids(v) {
      return Array.isArray(v) ? v.filter(function (x) { return typeof x === "string" && evIds[x]; }) : [];
    }
    var score = Math.max(0, Math.min(100, Math.round(Number(rec.score) || 0)));
    var verdict = (rec.verdict === "best" || rec.verdict === "ok" || rec.verdict === "bad") ? rec.verdict : "bad";
    var rank = getRank(score);
    return {
      score: score,
      passed: rec.passed === true && verdict !== "bad" && score >= 60,
      rankCode: rank.code,
      rankLabel: rank.label,
      verdict: verdict,
      decisionId: (typeof rec.decisionId === "string" && optIds[rec.decisionId]) ? rec.decisionId : null,
      flagged: ids(rec.flagged),
      correct: ids(rec.correct),
      missed: ids(rec.missed),
      wrong: ids(rec.wrong),
      flagPoints: Number(rec.flagPoints) || 0,
      penalty: Number(rec.penalty) || 0,
      decisionPoints: Number(rec.decisionPoints) || 0,
      completedAt: typeof rec.completedAt === "string" ? rec.completedAt : null
    };
  }

  // Разбирает JSON сохранения (из localStorage или из импортированного файла). null — если данные не похожи на сохранение.
  function parseSave(raw) {
    if (!raw) return null;
    try {
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return null;
      if (!parsed.results && !parsed.unlocked && !parsed.drafts && !parsed.version) return null;
      var s = defaultSave();
      if (Array.isArray(parsed.unlocked)) {
        parsed.unlocked.forEach(function (id) {
          if (getCase(id) && s.unlocked.indexOf(id) === -1) s.unlocked.push(id);
        });
      }
      if (parsed.results && typeof parsed.results === "object") {
        Object.keys(parsed.results).forEach(function (id) {
          var r = sanitizeResult(getCase(id), parsed.results[id]);
          if (r) s.results[id] = r;
        });
      }
      if (parsed.settings && typeof parsed.settings === "object") {
        s.settings.sound = parsed.settings.sound !== false;
        if (parsed.settings.difficulty && DIFFICULTY[parsed.settings.difficulty]) s.settings.difficulty = parsed.settings.difficulty;
      }
      // Черновики незавершённых дел. Старые сохранения без drafts просто получат пустой объект.
      if (parsed.drafts && typeof parsed.drafts === "object") {
        Object.keys(parsed.drafts).forEach(function (id) {
          var d = parsed.drafts[id];
          if (getCase(id) && d && typeof d === "object") {
            s.drafts[id] = {
              tab: typeof d.tab === "string" ? d.tab : "client",
              flagged: Array.isArray(d.flagged) ? d.flagged.filter(function (x) { return typeof x === "string"; }) : [],
              decisionId: typeof d.decisionId === "string" ? d.decisionId : null,
              updatedAt: typeof d.updatedAt === "string" ? d.updatedAt : null
            };
          }
        });
      }
      // Значки (v0.3): храним только известные id; уже заработанные в старых сохранениях отмечаем без «нового» тоста.
      if (parsed.achievements && typeof parsed.achievements === "object") {
        ACHIEVEMENTS.forEach(function (a) {
          if (parsed.achievements[a.id] && typeof parsed.achievements[a.id] === "string") s.achievements[a.id] = parsed.achievements[a.id];
        });
      }
      earnedAchievements(s).forEach(function (a) {
        if (!s.achievements[a.id]) s.achievements[a.id] = "";
      });
      // Задания смены (v0.6): храним только известные id; выполненные по старым результатам отмечаем без тоста.
      if (parsed.tasks && typeof parsed.tasks === "object") {
        TASKS.forEach(function (t) {
          if (parsed.tasks[t.id] && typeof parsed.tasks[t.id] === "string") s.tasks[t.id] = parsed.tasks[t.id];
        });
      }
      earnedTasks(s).forEach(function (t) {
        if (!s.tasks[t.id]) s.tasks[t.id] = "";
      });
      // Аккаунт сотрудника (v0.6): имя/позывной, табельный номер, дата привязки.
      if (parsed.profile && typeof parsed.profile === "object") {
        s.profile = {
          name: typeof parsed.profile.name === "string" ? parsed.profile.name.slice(0, 32) : "",
          id: typeof parsed.profile.id === "string" ? parsed.profile.id.slice(0, 24) : "",
          createdAt: typeof parsed.profile.createdAt === "string" ? parsed.profile.createdAt : ""
        };
      }
      // Заметки по делам (v0.7): храним до 4000 символов на дело.
      if (parsed.notes && typeof parsed.notes === "object") {
        Object.keys(parsed.notes).forEach(function (id) {
          if (getCase(id) && typeof parsed.notes[id] === "string" && parsed.notes[id].trim()) {
            s.notes[id] = parsed.notes[id].slice(0, 4000);
          }
        });
      }
      // Прочитанная почта (v0.7): только известные id писем.
      if (parsed.mail && typeof parsed.mail === "object") {
        MAIL.forEach(function (m) {
          if (parsed.mail[m.id] && typeof parsed.mail[m.id] === "string") s.mail[m.id] = parsed.mail[m.id];
        });
      }
      return s;
    } catch (e) {
      return null;
    }
  }

  function loadSave() {
    var raw = readStorage();
    return parseSave(raw) || defaultSave();
  }

  var save = loadSave();
  function persist() { writeStorage(JSON.stringify(save)); }

  // ---------- профили: переключение/создание ----------
  function resetRunState() {
    state.caseId = null;
    state.tab = "client";
    state.flagged = [];
    state.decisionId = null;
    state.lastResult = null;
    state.sheetOpen = false;
    state.letterId = null;
    state.knowledgeId = null;
    state.exitOpen = false;
    state.exitClosed = false;
  }
  function switchProfile(id) {
    if (!id || id === activeProfileId) return false;
    var found = null;
    for (var i = 0; i < profilesRegistry.profiles.length; i++) {
      if (profilesRegistry.profiles[i].id === id) { found = profilesRegistry.profiles[i]; break; }
    }
    if (!found) return false;
    persist();
    activeProfileId = found.id;
    profilesRegistry.activeId = found.id;
    writeStorageRaw(PROFILES_KEY, JSON.stringify(profilesRegistry));
    save = loadSave();
    resetRunState();
    state.screen = "profiles";
    render({ forceEnter: true });
    showToast("Профиль «" + found.name + "» активен");
    return true;
  }
  function createProfile(nameRaw) {
    var name = String(nameRaw || "").replace(/\s+/g, " ").trim().slice(0, 32);
    if (name.length < 2) {
      showToast("Введите название профиля (минимум 2 символа)");
      return false;
    }
    var existing = false;
    for (var i = 0; i < profilesRegistry.profiles.length; i++) {
      if (profilesRegistry.profiles[i].name.toLowerCase() === name.toLowerCase()) { existing = true; break; }
    }
    if (existing) {
      showToast("Профиль с таким названием уже есть");
      return false;
    }
    var id = "p-" + Date.now().toString(36) + "-" + Math.floor(Math.random() * 36).toString(36);
    profilesRegistry.profiles.push({ id: id, name: name, createdAt: new Date().toISOString() });
    profilesRegistry.activeId = id;
    writeStorageRaw(PROFILES_KEY, JSON.stringify(profilesRegistry));
    activeProfileId = id;
    save = defaultSave();
    persist();
    resetRunState();
    state.screen = "profiles";
    render({ forceEnter: true });
    showToast("Профиль «" + name + "» создан");
    return true;
  }

  var state = {
    screen: "title",
    caseId: null,
    tab: "client",
    flagged: [],
    decisionId: null,
    lastResult: null,
    demo: new URLSearchParams(window.location.search).get("demo") === "1",
    helpBack: "title",
    sheetOpen: false,
    letterId: null,
    knowledgeId: null,
    exitOpen: false,
    exitClosed: false,
    _lastScreen: null,
    _lastCase: null
  };

  // ---------- утилиты ----------
  function esc(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }
  function flagSvg(cls) {
    return '<svg class="' + (cls || "ico-flag") + '" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
      '<path d="M6 21V4"/><path d="M6 5h11l-2.2 4 2.2 4H6"/></svg>';
  }
  function getCase(id) {
    for (var i = 0; i < CASES.length; i++) if (CASES[i].id === id) return CASES[i];
    return null;
  }
  function caseIndex(id) {
    for (var i = 0; i < CASES.length; i++) if (CASES[i].id === id) return i;
    return -1;
  }
  function getRank(score) {
    for (var i = 0; i < RANKS.length; i++) if (score >= RANKS[i].min) return RANKS[i];
    return RANKS[RANKS.length - 1];
  }
  function isUnlocked(id) {
    if (state.demo) return true;
    if (caseIndex(id) === 0) return true;
    return save.unlocked.indexOf(id) !== -1;
  }
  function isPassed(id) {
    return !!(save.results[id] && save.results[id].passed);
  }
  function passedCount() {
    return CASES.filter(function (c) { return isPassed(c.id); }).length;
  }
  function averageScore() {
    var values = Object.keys(save.results).map(function (id) { return save.results[id].score; })
      .filter(function (v) { return typeof v === "number"; });
    if (!values.length) return null;
    var sum = values.reduce(function (a, b) { return a + b; }, 0);
    return Math.round(sum / values.length);
  }
  function evidenceFor(c, tab) {
    return c.evidence.filter(function (e) { return e.tab === tab; });
  }
  function firstTabWithEvidence(c) {
    for (var i = 0; i < TAB_DEFS.length; i++) {
      if (c.evidence.some(function (e) { return e.tab === TAB_DEFS[i].key; })) return TAB_DEFS[i].key;
    }
    return "client";
  }

  // ---------- черновики незавершённых дел (v0.2) ----------
  function getDraft(caseId) {
    return caseId && save.drafts[caseId] ? save.drafts[caseId] : null;
  }
  function draftFlagsCount(d) {
    if (!d || !Array.isArray(d.flagged)) return 0;
    return d.flagged.length;
  }
  function saveDraft() {
    if (!state.caseId) return;
    if (state.screen !== "case" && state.screen !== "decision") return;
    var c = getCase(state.caseId);
    if (!c) return;
    save.drafts[state.caseId] = {
      tab: state.tab || "client",
      flagged: state.flagged.slice(),
      decisionId: state.decisionId || null,
      updatedAt: new Date().toISOString()
    };
    persist();
  }
  function clearDraft(caseId) {
    if (caseId && save.drafts[caseId]) {
      delete save.drafts[caseId];
      persist();
    }
  }

  // ---------- звук (WebAudio, опционально, без файлов) ----------
  var audioCtx = null;
  function sfx(kind) {
    if (!save.settings || save.settings.sound === false) return;
    try {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === "suspended" && audioCtx.resume) audioCtx.resume();
      var patterns = {
        flag: [[660, 0, 0.07], [880, 0.07, 0.09]],
        unflag: [[520, 0, 0.06], [390, 0.06, 0.08]],
        tick: [[700, 0, 0.035]],
        win: [[523, 0, 0.09], [659, 0.09, 0.09], [784, 0.18, 0.16]],
        lose: [[330, 0, 0.12], [247, 0.12, 0.2]]
      };
      var notes = patterns[kind] || patterns.tick;
      var now = audioCtx.currentTime;
      notes.forEach(function (n) {
        var osc = audioCtx.createOscillator();
        var gain = audioCtx.createGain();
        osc.type = kind === "win" ? "triangle" : "sine";
        osc.frequency.setValueAtTime(n[0], now + n[1]);
        gain.gain.setValueAtTime(0.0001, now + n[1]);
        gain.gain.exponentialRampToValueAtTime(0.055, now + n[1] + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + n[1] + n[2]);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now + n[1]);
        osc.stop(now + n[1] + n[2] + 0.02);
      });
    } catch (e) { /* звук не критичен для игры */ }
  }

  // ---------- всплывающее уведомление ----------
  var toastTimer = null;
  function showToast(msg) {
    try {
      var el = document.getElementById("rf-toast");
      if (!el) {
        el = document.createElement("div");
        el.id = "rf-toast";
        el.className = "toast";
        el.setAttribute("role", "status");
        el.setAttribute("aria-live", "polite");
        document.body.appendChild(el);
      }
      el.textContent = msg;
      el.className = "toast is-show";
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(function () {
        el.className = "toast";
      }, 2800);
    } catch (e) { /* no-op */ }
  }

  // ---------- «Поделиться результатом» ----------
  function shareTextFor(c, r) {
    var option = null;
    if (c && c.decision && c.decision.options) {
      c.decision.options.forEach(function (o) { if (o.id === r.decisionId) option = o; });
    }
    var totalFlags = c.evidence.filter(function (e) { return e.flag; }).length;
    var lines = [
      "«Красный флаг» — " + c.caseNo + " «" + c.title + "»",
      "Результат: " + r.score + "/100 · ранг " + r.rankCode + " («" + r.rankLabel + "»)",
      "Найдено флагов: " + r.correct.length + " из " + totalFlags + " · ложных тревог: " + r.wrong.length,
      "Решение: " + (VERDICT_LABELS[r.verdict] || "—") + (option ? " — «" + option.label + "»" : ""),
      "Итог: " + (r.passed ? "дело засчитано" : "дело не засчитано") + "."
    ];
    return lines.join("\n");
  }
  // Синхронное копирование (работает по file:// в большинстве браузеров и сразу даёт ответ).
  function copyTextSync(text) {
    try {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "readonly");
      ta.style.position = "fixed";
      ta.style.top = "-2000px";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return !!ok;
    } catch (e) { return false; }
  }
  // Асинхронное копирование через Clipboard API (https, мобильные браузеры).
  function copyTextAsync(text, cb) {
    var finished = false;
    function finish(ok) {
      if (finished) return;
      finished = true;
      cb(!!ok);
    }
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { finish(true); }, function () { finish(false); });
        setTimeout(function () { finish(false); }, 1500);
        return;
      }
    } catch (e) { /* ниже — отказ */ }
    finish(false);
  }

  // ---------- прогресс в файл: экспорт и импорт (v0.3) ----------
  function exportProgress() {
    try {
      var data = JSON.stringify(save, null, 2);
      var blob = new Blob([data], { type: "application/json" });
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url;
      a.download = "krasny-flag-progress.json";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { try { URL.revokeObjectURL(url); } catch (e) { /* no-op */ } }, 2000);
      showToast("Файл прогресса скачан: krasny-flag-progress.json");
    } catch (e) {
      showToast("Не удалось сохранить файл прогресса в этом браузере");
    }
  }

  function mergeSave(current, incoming) {
    var merged = defaultSave();
    merged.unlocked = current.unlocked.slice();
    incoming.unlocked.forEach(function (id) { if (merged.unlocked.indexOf(id) === -1) merged.unlocked.push(id); });
    merged.results = {};
    Object.keys(current.results).forEach(function (id) { merged.results[id] = current.results[id]; });
    Object.keys(incoming.results).forEach(function (id) {
      var a = merged.results[id];
      var b = incoming.results[id];
      if (!a) { merged.results[id] = b; return; }
      if (b.score > a.score || (b.passed && !a.passed)) merged.results[id] = b;
    });
    merged.drafts = {};
    Object.keys(current.drafts).forEach(function (id) { merged.drafts[id] = current.drafts[id]; });
    Object.keys(incoming.drafts).forEach(function (id) { if (!merged.drafts[id]) merged.drafts[id] = incoming.drafts[id]; });
    merged.achievements = {};
    Object.keys(current.achievements || {}).forEach(function (id) { merged.achievements[id] = current.achievements[id]; });
    Object.keys(incoming.achievements || {}).forEach(function (id) { if (!merged.achievements[id]) merged.achievements[id] = incoming.achievements[id]; });
    earnedAchievements(merged).forEach(function (a) { if (!merged.achievements[a.id]) merged.achievements[a.id] = new Date().toISOString(); });
    // Задания смены (v0.6) и аккаунт: объединяем, имя с текущего устройства приоритетнее.
    merged.tasks = {};
    Object.keys(current.tasks || {}).forEach(function (id) { merged.tasks[id] = current.tasks[id]; });
    Object.keys(incoming.tasks || {}).forEach(function (id) { if (!merged.tasks[id]) merged.tasks[id] = incoming.tasks[id]; });
    earnedTasks(merged).forEach(function (t) { if (!merged.tasks[t.id]) merged.tasks[t.id] = new Date().toISOString(); });
    var curProf = current.profile || {};
    var incProf = incoming.profile || {};
    merged.profile = (curProf.name || curProf.id) ? { name: curProf.name || "", id: curProf.id || "", createdAt: curProf.createdAt || "" }
      : { name: incProf.name || "", id: incProf.id || "", createdAt: incProf.createdAt || "" };
    // Заметки по делам и прочитанная почта (v0.7): объединяем, текущие заметки приоритетнее.
    merged.notes = {};
    Object.keys(incoming.notes || {}).forEach(function (id) { if (typeof incoming.notes[id] === "string") merged.notes[id] = incoming.notes[id]; });
    Object.keys(current.notes || {}).forEach(function (id) { if (typeof current.notes[id] === "string" && current.notes[id].trim()) merged.notes[id] = current.notes[id]; });
    merged.mail = {};
    Object.keys(incoming.mail || {}).forEach(function (id) { if (typeof incoming.mail[id] === "string") merged.mail[id] = incoming.mail[id]; });
    Object.keys(current.mail || {}).forEach(function (id) { if (typeof current.mail[id] === "string") merged.mail[id] = current.mail[id]; });
    merged.settings = {
      sound: !(current.settings && current.settings.sound === false),
      difficulty: (current.settings && DIFFICULTY[current.settings.difficulty]) ? current.settings.difficulty : "standard"
    };
    return merged;
  }

  function applyIncomingSave(incoming, okMessage) {
    save = mergeSave(save, incoming);
    persist();
    state.screen = "hub";
    state.caseId = null;
    state.lastResult = null;
    state.sheetOpen = false;
    showToast(okMessage || "Прогресс загружен и объединён с текущим");
    render({ forceEnter: true });
    return true;
  }

  function importProgressText(text) {
    var incoming = parseSave(text);
    if (!incoming) {
      showToast("Не удалось прочитать файл: это не файл прогресса «Красного флага»");
      return false;
    }
    return applyIncomingSave(incoming, "Прогресс загружен и объединён с текущим");
  }

  // ---------- перенос прогресса на телефон: код RF1. + base64(JSON) (v0.6) ----------
  function encodeTransfer(s) {
    var payload = {
      version: 3,
      unlocked: s.unlocked || [],
      results: s.results || {},
      drafts: s.drafts || {},
      achievements: s.achievements || {},
      tasks: s.tasks || {},
      profile: s.profile || { name: "", id: "", createdAt: "" },
      settings: s.settings || { sound: true }
    };
    return "RF1." + btoa(unescape(encodeURIComponent(JSON.stringify(payload))));
  }
  function decodeTransfer(text) {
    var t = String(text || "").replace(/\s+/g, "");
    if (!t) return null;
    if (t.indexOf("RF1.") === 0) t = t.slice(4);
    if (!/^[A-Za-z0-9+/=]+$/.test(t)) return null;
    try {
      var json = decodeURIComponent(escape(atob(t)));
      return parseSave(json);
    } catch (e) { return null; }
  }
  function importTransferCode(text) {
    var incoming = decodeTransfer(text);
    if (!incoming) {
      showToast("Не удалось прочитать код переноса. Скопируйте его целиком, начиная с RF1.");
      return false;
    }
    return applyIncomingSave(incoming, "Прогресс из кода загружен и объединён с текущим");
  }
  // Аккаунт сотрудника (v0.6): локальная привязка имени и табельного номера.
  function bindAccountFromInput() {
    var input = app.querySelector('[data-role="account-name"]');
    if (!input) return;
    var name = String(input.value || "").replace(/\s+/g, " ").trim();
    if (name.length < 2) {
      showToast("Введите имя или позывной (минимум 2 символа)");
      if (typeof input.focus === "function") input.focus();
      return;
    }
    if (name.length > 32) name = name.slice(0, 32);
    save.profile = save.profile || { name: "", id: "", createdAt: "" };
    var isNew = !save.profile.name;
    save.profile.name = name;
    if (!save.profile.id) save.profile.id = "MRD-" + Math.floor(1000 + Math.random() * 9000);
    if (!save.profile.createdAt) save.profile.createdAt = new Date().toISOString();
    persist();
    render({ forceEnter: false });
    showToast((isNew ? "Аккаунт привязан: " : "Имя сотрудника обновлено: ") + "«" + name + "» · табельный номер " + save.profile.id);
  }
  function unbindAccount() {
    if (!window.confirm("Отвязать аккаунт сотрудника? Прогресс, опыт и достижения останутся на этом устройстве.")) return;
    save.profile = { name: "", id: "", createdAt: "" };
    persist();
    render();
    showToast("Аккаунт отвязан. Прогресс остался на устройстве");
  }

  // ---------- логика дела ----------
  function computeResult(c, flaggedIds, decisionId) {
    var flagged = flaggedIds.slice();
    var option = null;
    c.decision.options.forEach(function (o) { if (o.id === decisionId) option = o; });
    var trueFlags = c.evidence.filter(function (e) { return e.flag; });
    var correct = trueFlags.filter(function (e) { return flagged.indexOf(e.id) !== -1; });
    var missed = trueFlags.filter(function (e) { return flagged.indexOf(e.id) === -1; });
    var wrong = c.evidence.filter(function (e) { return !e.flag && flagged.indexOf(e.id) !== -1; });
    var flagPoints = trueFlags.length ? Math.round((correct.length / trueFlags.length) * 60) : 60;
    var penalty = wrong.length * difficultyCfg().penalty;
    var decisionPoints = option ? option.points : 0;
    var score = Math.max(0, Math.min(100, flagPoints - penalty + decisionPoints));
    var passed = !!(option && option.verdict !== "bad" && score >= 60);
    var rank = getRank(score);
    return {
      score: score,
      passed: passed,
      rankCode: rank.code,
      rankLabel: rank.label,
      verdict: option ? option.verdict : "bad",
      decisionId: decisionId,
      flagged: flagged,
      correct: correct.map(function (e) { return e.id; }),
      missed: missed.map(function (e) { return e.id; }),
      wrong: wrong.map(function (e) { return e.id; }),
      flagPoints: flagPoints,
      penalty: penalty,
      decisionPoints: decisionPoints,
      completedAt: new Date().toISOString()
    };
  }

  function unlockNext(caseId) {
    var idx = caseIndex(caseId);
    var next = CASES[idx + 1];
    if (next && save.unlocked.indexOf(next.id) === -1) save.unlocked.push(next.id);
  }

  function submitDecision() {
    if (!state.decisionId) return;
    var c = getCase(state.caseId);
    if (!c) return;
    var xpBefore = totalXpFor(save);
    var gradeBefore = gradeInfoFor(xpBefore).index;
    var result = computeResult(c, state.flagged, state.decisionId);
    var existing = save.results[c.id];
    var isBetter = !existing || result.score > existing.score || (result.passed && !existing.passed);
    if (isBetter) save.results[c.id] = result;
    if (result.passed) unlockNext(c.id);
    delete save.drafts[c.id];
    // Значки и задания (v0.3 / v0.6): фиксируем новые награды после сохранения результата.
    save.achievements = save.achievements || {};
    save.tasks = save.tasks || {};
    var freshAch = earnedAchievements(save).filter(function (a) { return !save.achievements[a.id]; });
    freshAch.forEach(function (a) { save.achievements[a.id] = new Date().toISOString(); });
    var freshTasks = earnedTasks(save).filter(function (t) { return !save.tasks[t.id]; });
    freshTasks.forEach(function (t) { save.tasks[t.id] = new Date().toISOString(); });
    persist();
    state.lastResult = result;
    state.sheetOpen = false;
    state.screen = "debrief";
    sfx(result.passed ? "win" : "lose");
    var xpAfter = totalXpFor(save);
    var gained = xpAfter - xpBefore;
    var after = gradeInfoFor(xpAfter);
    var msgParts = [];
    if (freshAch.length) msgParts.push("Новый значок: " + freshAch.map(function (a) { return "«" + a.label + "»"; }).join(", "));
    if (freshTasks.length) msgParts.push("Задание выполнено: " + freshTasks.map(function (t) { return "«" + t.label + "»"; }).join(", "));
    if (after.index > gradeBefore) msgParts.push("Повышение: «" + after.grade.label + "»");
    if (msgParts.length) {
      var msg = msgParts.join(" · ");
      if (gained > 0) msg += " (+" + gained + " XP)";
      showToast(msg);
    }
    render({ forceEnter: true });
  }

  // ---------- навигация ----------
  function goHub() {
    state.screen = "hub";
    state.caseId = null;
    state.lastResult = null;
    state.sheetOpen = false;
    state.letterId = null;
    state.knowledgeId = null;
    render();
  }
  // Сброс текущего дела: чистим отметки, решение и черновик, прогресс других дел сохраняем.
  function resetCase() {
    if (!state.caseId) return;
    var c = getCase(state.caseId);
    if (!c) return;
    if (!window.confirm("Сбросить отметки и решение дела «" + c.title + "»? Прогресс по другим делам останется.")) return;
    state.flagged = [];
    state.decisionId = null;
    clearDraft(c.id);
    state.lastResult = null;
    state.sheetOpen = false;
    state.screen = "case";
    render({ forceEnter: true });
    showToast("Дело «" + c.title + "» сброшено — начните анализ заново");
  }
  function openBrief(id) {
    if (!isUnlocked(id)) return;
    state.caseId = id;
    state.flagged = [];
    state.decisionId = null;
    state.lastResult = null;
    state.sheetOpen = false;
    state.screen = "brief";
    render();
  }
  function enterCase(id, resume) {
    if (!isUnlocked(id)) return;
    var c = getCase(id);
    if (!c) return;
    state.caseId = id;
    state.flagged = [];
    state.decisionId = null;
    state.lastResult = null;
    state.tab = firstTabWithEvidence(c);
    state.sheetOpen = false;
    if (resume !== false) {
      var d = getDraft(id);
      if (d) {
        var tabOk = TAB_DEFS.some(function (t) { return t.key === d.tab; });
        state.tab = tabOk ? d.tab : state.tab;
        state.flagged = (d.flagged || []).filter(function (fid) {
          return c.evidence.some(function (e) { return e.id === fid; });
        });
        state.decisionId = (d.decisionId && c.decision.options.some(function (o) { return o.id === d.decisionId; })) ? d.decisionId : null;
      }
    } else {
      clearDraft(id);
    }
    state.screen = "case";
    render();
  }
  function openDebrief(id) {
    var c = getCase(id);
    var r = save.results[id];
    if (!c || !r) return;
    state.caseId = id;
    state.lastResult = r;
    state.flagged = Array.isArray(r.flagged) ? r.flagged.slice() : [];
    state.decisionId = r.decisionId || null;
    state.sheetOpen = false;
    state.screen = "debrief";
    render({ forceEnter: true });
  }
  function toggleFlag(id) {
    var i = state.flagged.indexOf(id);
    if (i === -1) state.flagged.push(id);
    else state.flagged.splice(i, 1);
    sfx(i === -1 ? "flag" : "unflag");
    saveDraft();
    render();
  }
  function setTab(tab) {
    if (state.tab === tab) return;
    state.tab = tab;
    saveDraft();
    render();
  }
  function selectDecision(id) {
    if (state.decisionId === id) return;
    state.decisionId = id;
    sfx("tick");
    saveDraft();
    render();
  }

  // ---------- рендер: общие части ----------
  function footer() {
    return '<footer class="footnote">Учебный вымышленный проект · Не является юридической консультацией · Все компании и персонажи выдуманы · v0.9.0</footer>';
  }

  // Таймер смены (v0.5): декоративный счётчик времени с момента открытия игры.
  var shiftStartedAt = Date.now();
  function shiftClock() {
    var total = Math.floor((Date.now() - shiftStartedAt) / 1000);
    var mm = Math.floor(total / 60);
    var ss = total % 60;
    return (mm < 10 ? "0" : "") + mm + ":" + (ss < 10 ? "0" : "") + ss;
  }
  setInterval(function () {
    var el = document.querySelector(".topbar__time");
    if (el) el.textContent = shiftClock();
  }, 1000);

  function soundIcon(on) {
    return '<svg class="ico-sound" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
      '<path d="M4 9v6h4l5 4V5L8 9H4z"/>' +
      (on ? '<path d="M16 8.5a5 5 0 0 1 0 7"/><path d="M19 6a8.5 8.5 0 0 1 0 12"/>' : '<path d="M17 9l5 6M22 9l-5 6"/>') +
    '</svg>';
  }

  function exitIcon() {
    return '<svg class="ico-exit" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
      '<path d="M12 3v9"/><path d="M6.6 6.6a7.5 7.5 0 1 0 10.8 0"/>' +
      '</svg>';
  }
  function homeIcon() {
    return '<svg class="ico-home" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
      '<path d="M3 10.5 12 3l9 7.5"/><path d="M5.5 9.5V21h13V9.5"/><path d="M9.2 21v-6h5.6v6"/>' +
      '</svg>';
  }

  // Оконное приложение «Красный Флаг.exe» (WebView2): у него есть мост window.chrome.webview.
  function isDesktopShell() {
    return !!(window.chrome && window.chrome.webview && typeof window.chrome.webview.postMessage === "function");
  }

  // Диалог выхода (v0.8.2): подтверждение и экран «игра завершена» для браузера.
  function exitModalHtml() {
    if (state.exitClosed) {
      return '<div class="exit-overlay" role="dialog" aria-modal="true" aria-labelledby="exit-closed-title">' +
        '<div class="exit-modal">' +
          '<div class="eyebrow">Смена окончена</div>' +
          '<h2 id="exit-closed-title">Игра завершена</h2>' +
          '<p class="exit-modal__text">Прогресс сохранён. ' + (isDesktopShell()
            ? 'Окно приложения закроется автоматически.'
            : 'Закройте вкладку или окно браузера (на iPhone и iPad — кнопкой закрытия вкладки в Safari).') + '</p>' +
          '<div class="exit-modal__actions"><button class="btn btn--primary" data-action="exit-return">Вернуться в игру</button></div>' +
        '</div>' +
      '</div>';
    }
    if (!state.exitOpen) return '';
    return '<div class="exit-overlay" role="dialog" aria-modal="true" aria-labelledby="exit-title">' +
      '<div class="exit-modal">' +
        '<div class="eyebrow">Выход</div>' +
        '<h2 id="exit-title">Выйти из игры?</h2>' +
        '<p class="exit-modal__text">Прогресс сохранён на этом устройстве. ' + (isDesktopShell()
          ? 'Приложение закроется.'
          : 'Если браузер не закроет вкладку сам — закройте её вручную.') + '</p>' +
        '<div class="exit-modal__actions">' +
          '<button class="btn btn--ghost" data-action="exit-cancel">Остаться</button>' +
          '<button class="btn btn--primary btn--danger" data-action="exit-confirm">Выйти</button>' +
        '</div>' +
      '</div>' +
    '</div>';
  }

  function openExitDialog() {
    state.exitOpen = true;
    state.exitClosed = false;
    sfx("tick");
    render();
  }

  function cancelExit() {
    state.exitOpen = false;
    render();
    var opener = app.querySelector('[data-action="exit-game"]');
    if (opener && typeof opener.focus === "function") opener.focus({ preventScroll: true });
  }

  function confirmExit() {
    try { persist(); } catch (e) { /* no-op */ }
    state.exitOpen = false;
    if (isDesktopShell()) {
      try { window.chrome.webview.postMessage("quit"); } catch (e) { /* no-op */ }
      render();
      return;
    }
    try { window.close(); } catch (e) { /* no-op */ }
    // Браузер обычно не даёт скрипту закрыть вкладку — показываем подсказку, как закрыть вручную.
    setTimeout(function () {
      if (document.hidden) return;
      state.exitClosed = true;
      state.exitOpen = false;
      render();
    }, 350);
  }

  function topbar() {
    var soundOn = !save.settings || save.settings.sound !== false;
    var xp = totalXpFor(save);
    var unread = unreadMailCountFor(save);
    return '<header class="topbar"><div class="wrap topbar__inner">' +
      '<button class="brand" data-action="go-hub" aria-label="К журналу дел">' +
        '<span class="brand__mark">' + flagSvg() + '</span>' +
        '<span class="brand__name">КРАСНЫЙ ФЛАГ</span>' +
      '</button>' +
      (state.screen !== "hub" ? '<button class="topbar__icon topbar__icon--home" data-action="go-hub" aria-label="Главный экран" title="Главный экран">' + homeIcon() + '</button>' : '') +
      '<div class="topbar__right">' +
        (state.demo ? '<button class="demo-badge" data-action="toggle-demo" title="Нажмите, чтобы выключить демо-режим">демо · выкл</button>' : '') +
        '<span class="topbar__timer" title="Время смены" aria-hidden="true"><span class="topbar__timer-dot"></span>СМЕНА <span class="topbar__time">' + shiftClock() + '</span></span>' +
        '<span class="topbar__xp" title="Опыт сотрудника">★ ' + xp + ' XP</span>' +
        '<span class="topbar__count">Дел: ' + passedCount() + '/' + CASES.length + '</span>' +
        '<button class="topbar__icon" data-action="toggle-sound" aria-pressed="' + (soundOn ? 'true' : 'false') + '" aria-label="' + (soundOn ? 'Выключить звук' : 'Включить звук') + '" title="' + (soundOn ? 'Звук включён' : 'Звук выключен') + '">' + soundIcon(soundOn) + '</button>' +
        '<button class="topbar__icon topbar__icon--exit" data-action="exit-game" aria-label="Выйти из игры" title="Выйти из игры">' + exitIcon() + '</button>' +
        (state.screen !== "career" ? '<button class="topbar__link" data-action="go-career">Развитие</button>' : '') +
        (state.screen !== "inbox" ? '<button class="topbar__link topbar__link--inbox" data-action="go-inbox">Почта' + (unread > 0 ? ' <span class="dot-count" aria-label="непрочитанных: ' + unread + '">' + unread + '</span>' : '') + '</button>' : '') +
        (state.screen !== "glossary" ? '<button class="topbar__link topbar__link--glossary" data-action="go-glossary">Справочник</button>' : '') +
        (state.screen !== "knowledge" ? '<button class="topbar__link topbar__link--knowledge" data-action="go-knowledge">Знания</button>' : '') +
        (state.screen !== "help" ? '<button class="topbar__link" data-action="go-help">Как играть</button>' : '') +
      '</div>' +
    '</div></header>';
  }

  // Пошаговый индикатор: 0 — досье, 1 — решение, 2 — разбор.
  function renderSteps(active) {
    var defs = ["Досье", "Решение", "Разбор"];
    return '<ol class="steps" aria-label="Этапы расследования">' + defs.map(function (label, i) {
      var cls = i < active ? "is-done" : (i === active ? "is-active" : "");
      return '<li class="steps__item ' + cls + '"' + (i === active ? ' aria-current="step"' : '') + '>' +
        '<span class="steps__num" aria-hidden="true">' + (i < active ? "✓" : (i + 1)) + '</span>' +
        '<span class="steps__label">' + label + '</span></li>';
    }).join('<li class="steps__sep" aria-hidden="true"></li>') + '</ol>';
  }

  function pillsForEvidence(e) {
    return '<span class="pill pill--' + esc(e.tab) + '">' + esc(e.kind) + '</span>';
  }

  // ---------- экраны ----------
  function renderTitle() {
    var results = Object.keys(save.results);
    var passed = passedCount();
    var avg = averageScore();
    var xp = totalXpFor(save);
    var gi = gradeInfoFor(xp);
    var prof = save.profile || { name: "", id: "" };
    var mockFacts = [
      "Оборот вырос в 60 раз",
      "92% уходит в тот же день",
      "Бенефициар не раскрыт"
    ];
    var mockHtml = mockFacts.map(function (fact, i) {
      return '<button type="button" class="mock__row" data-action="mock-flag" data-id="m' + (i + 1) + '" aria-pressed="false">' +
        '<span>' + fact + '</span>' + flagSvg() + '</button>';
    }).join("");
    var tickerItems = [
      "ДРОБЛЕНИЕ ПЛАТЕЖЕЙ", "ОБОЛОЧКИ И ТРАНЗИТ", "ФАЛЬСИФИКАЦИЯ ОТЧЁТНОСТИ",
      "DEEPFAKE-ЗВОНКИ", "ДРОППЕРСТВО", "ОБХОД САНКЦИЙ", "ОФШОРЫ", "КРИПТО-СХЕМЫ"
    ].map(function (t) { return '<span class="ticker__item">' + t + '</span>'; }).join("");
    return '<div class="hero"><div class="wrap hero__grid">' +
      '<div class="hero__copy">' +
        '<div class="hero__brand"><span class="brand__mark">' + flagSvg() + '</span><span>БАНК «МЕРИДИАН» · ФИНАНСОВЫЙ МОНИТОРИНГ</span></div>' +
        '<h1 class="hero__title">КРАСНЫЙ<br><span>ФЛАГ</span></h1>' +
        '<p class="hero__tagline">Каждая транзакция — чья-то история.<br>Каждый клиент — чей-то риск.</p>' +
        '<p class="hero__lead">Детектив о финансовых преступлениях, основанный на реальных заголовках 2016–2025 годов. Вы — стажёр комплаенса: изучайте досье, находите красные флаги и принимайте решения, от которых зависят чужие деньги.</p>' +
        '<div class="hero__actions">' +
          '<button class="btn btn--primary btn--lg" data-action="go-hub">' + (results.length ? 'Продолжить смену' : 'Начать смену') + ' →</button>' +
          '<button class="btn btn--ghost btn--lg" data-action="go-help">Как играть</button>' +
          '<button class="btn btn--ghost btn--lg" data-action="exit-game">Выход из игры</button>' +
        '</div>' +
        (results.length ? '<p class="hero__progress">Засчитано дел: <strong>' + passed + ' из ' + CASES.length + '</strong>' + (avg !== null ? ' · средний балл: <strong>' + avg + '</strong>' : '') + '</p>' : '') +
        (prof.name ? '<p class="hero__account"><span class="hero__account-name">' + esc(prof.name) + '</span> · ' + esc(gi.grade.label) + ' · <strong>' + xp + ' XP</strong></p>' : '') +
        '<div class="hero__links">' +
          '<button class="textlink" data-action="toggle-demo">' + (state.demo ? 'Демо-режим включён: все дела открыты' : 'Открыть все дела для проверки (демо-режим)') + '</button>' +
          '<button class="textlink" data-action="go-transfer">Перенос прогресса на телефон</button>' +
          '<button class="textlink" data-action="go-profiles">Профили смены</button>' +
        '</div>' +
        '<div class="difficulty" role="group" aria-label="Уровень сложности">' +
          '<span class="difficulty__label">Сложность</span>' +
          DIFFICULTY_ORDER.map(function (k) {
            var d = DIFFICULTY[k];
            var on = k === difficultyKey();
            return '<button class="difficulty__btn' + (on ? ' is-active' : '') + '" data-action="set-difficulty" data-diff="' + k + '" aria-pressed="' + (on ? 'true' : 'false') + '" title="' + esc(d.note) + '">' + esc(d.label) + '</button>';
          }).join("") +
        '</div>' +
        '<p class="difficulty__note">' + esc(difficultyCfg().note) + '</p>' +
        '<div class="hero__chips">' +
          '<span class="chip">' + CASES.length + ' дел</span>' +
          '<span class="chip">10–15 минут на дело</span>' +
          '<span class="chip chip--red">Основано на реальных историях</span>' +
        '</div>' +
        '<div class="ticker" aria-hidden="true"><div class="ticker__track">' + tickerItems + tickerItems + '</div></div>' +
      '</div>' +
      '<aside class="hero__card"><div class="mock">' +
        '<div class="mock__top"><span>ДЕЛО № 007</span><span class="mock__dot"></span></div>' +
        '<div class="mock__title">Тихий транзит</div>' +
        '<div class="mock__sub">ООО «БалтТрансЛогистик»</div>' +
        mockHtml +
        '<div class="mock__stamp">КРАСНЫЙ ФЛАГ?</div>' +
        '<div class="mock__foot"><span>Нажмите, чтобы отметить факт</span><span class="mock__count" aria-live="polite">Отмечено: 0</span></div>' +
      '</div></aside>' +
    '</div>' + footer() + '</div>';
  }

  function renderHub() {
    var passed = passedCount();
    var avg = averageScore();
    var pct = Math.round((passed / CASES.length) * 100);
    var earnedAch = earnedAchievements(save);
    var badgesHtml = '<div class="badges" aria-label="Значки">' +
      '<div class="badges__title">Значки: ' + earnedAch.length + ' из ' + ACHIEVEMENTS.length + '</div>' +
      '<ul class="badges__list">' + ACHIEVEMENTS.map(function (a) {
        var on = !!(save.achievements && save.achievements[a.id]);
        return '<li class="badge' + (on ? ' is-on' : '') + '" data-ach="' + esc(a.id) + '" title="' + esc(a.desc) + '">' +
          '<span class="badge__dot" aria-hidden="true">' + (on ? "★" : "·") + '</span>' +
          '<span class="badge__label">' + esc(a.label) + '</span></li>';
      }).join("") + '</ul>' +
    '</div>';
    var cards = CASES.map(function (c, idx) {
      var res = save.results[c.id];
      var draft = getDraft(c.id);
      var draftN = draftFlagsCount(draft);
      var unlocked = isUnlocked(c.id);
      var status, statusHtml, actionHtml;
      if (res && res.passed) {
        status = "passed";
        statusHtml = '<div class="case-card__score"><strong>' + res.score + '</strong><span>/100</span></div>' +
          '<div class="case-card__rank">' + esc(res.rankCode) + ' · ' + esc(res.rankLabel) + '</div>' +
          '<div class="status-line status-line--green">Засчитано</div>';
        actionHtml = '<div class="case-card__actions">' +
          '<button class="btn btn--ghost btn--sm" data-action="open-debrief" data-id="' + esc(c.id) + '">Разбор</button>' +
          '<button class="btn btn--ghost btn--sm" data-action="open-brief" data-id="' + esc(c.id) + '">Переиграть</button>' +
        '</div>';
      } else if (!unlocked) {
        status = "locked";
        statusHtml = '<div class="status-line status-line--dim">Закрыто</div>' +
          '<div class="case-card__hint">Засчитайте предыдущее дело, чтобы открыть это.</div>';
        actionHtml = '<button class="btn btn--ghost btn--sm" disabled>Закрыто</button>';
      } else {
        status = "open";
        statusHtml = (draft ? '<div class="status-line status-line--blue">Черновик: отмечено флагов — ' + draftN + '</div>' : '') +
          (res ? '<div class="status-line status-line--amber">Лучшая попытка: ' + res.score + ' · не засчитано</div>' : '') +
          '<div class="status-line status-line--amber">Доступно</div>';
        actionHtml = '<div class="case-card__actions">' +
          (res ? '<button class="btn btn--ghost btn--sm" data-action="open-debrief" data-id="' + esc(c.id) + '">Разбор</button>' : '') +
          '<button class="btn btn--primary btn--sm" data-action="open-brief" data-id="' + esc(c.id) + '">' +
            (draft ? 'Продолжить' : (res ? 'Открыть снова' : 'Открыть дело')) + '</button>' +
        '</div>';
      }
      return '<article class="case-card case-card--' + status + '">' +
        '<div class="case-card__body">' +
          '<div class="case-card__no">' + esc(c.caseNo) + ' · ' + esc(c.date) + ' · ' + esc(c.difficulty) + '</div>' +
          '<h2 class="case-card__title">' + esc(c.title) + '</h2>' +
          '<p class="case-card__sub">' + esc(c.subtitle) + '</p>' +
          '<div class="case-card__meta">' +
            '<span class="chip chip--amber">' + esc(c.theme) + '</span>' +
            '<span class="chip">' + esc(c.inspiredBy) + '</span>' +
          '</div>' +
        '</div>' +
        '<div class="case-card__side">' + statusHtml + actionHtml + '</div>' +
      '</article>';
    }).join("");

    var xp = totalXpFor(save);
    var gi = gradeInfoFor(xp);
    var prof = save.profile || { name: "", id: "" };
    var agentHtml = '<section class="agent-strip" aria-label="Сотрудник и развитие">' +
      '<div class="agent-strip__who">' +
        '<div class="agent-strip__avatar" aria-hidden="true">' + esc((prof.name || "С").slice(0, 1).toUpperCase()) + '</div>' +
        '<div>' +
          '<div class="agent-strip__name">' + (prof.name ? esc(prof.name) : 'Аккаунт не привязан') + '</div>' +
          '<div class="agent-strip__meta">' + (prof.id ? 'Табельный номер ' + esc(prof.id) + ' · ' : '') + esc(gi.grade.label) + ' · ' + xp + ' XP</div>' +
        '</div>' +
      '</div>' +
      '<div class="agent-strip__xp">' +
        '<div class="xp-bar" role="progressbar" aria-label="Опыт до следующего грейда" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + gi.pct + '"><span style="width:' + gi.pct + '%"></span></div>' +
        '<div class="agent-strip__next">' + (gi.next ? 'До грейда «' + esc(gi.next.label) + '»: ' + gi.toNext + ' XP' : 'Максимальный грейд достигнут') + '</div>' +
      '</div>' +
      '<div class="agent-strip__actions">' +
        '<button class="btn btn--primary btn--sm" data-action="go-career">Развитие →</button>' +
        '<button class="btn btn--ghost btn--sm" data-action="go-transfer">Перенос на телефон</button>' +
      '</div>' +
    '</section>';

    // Планёрка (v0.7): утренняя сводка смены, почта и следующее дело в работе.
    var unread = unreadMailCountFor(save);
    var nextCase = nextOpenCaseFor(save);
    var planerkaText = unread > 0
      ? 'У вас ' + unread + ' ' + (unread === 1 ? 'непрочитанное письмо' : (unread < 5 ? 'непрочитанных письма' : 'непрочитанных писем')) + ' от руководства и коллег.'
      : (nextCase ? 'Новых писем нет. Следующее дело в работе: «' + esc(nextCase.title) + '».' : 'Все дела смены закрыты — можно переигрывать их ради лучшего результата.');
    var planerkaHtml = '<section class="planerka" aria-label="Планёрка">' +
      '<div class="planerka__lead">' +
        '<span class="planerka__clock" aria-hidden="true">09:00</span>' +
        '<div class="planerka__text"><strong>Планёрка</strong><span>' + planerkaText + '</span></div>' +
      '</div>' +
      '<div class="planerka__actions">' +
        '<button class="btn btn--ghost btn--sm" data-action="go-inbox">Входящие' + (unread > 0 ? ' <span class="dot-count">' + unread + '</span>' : '') + '</button>' +
        '<button class="btn btn--ghost btn--sm" data-action="go-knowledge">Знания ' + knowledgeUnlockedFor(save).length + '/' + KNOWLEDGE.length + '</button>' +
        '<button class="btn btn--ghost btn--sm" data-action="go-glossary">Справочник терминов</button>' +
      '</div>' +
    '</section>';

    return '<div class="eyebrow">Банк «Меридиан» · отдел финансового мониторинга</div>' +
      '<div class="page-head"><div><h1>Журнал дел</h1><p class="lead">Смена начинается с папки на столе. Выберите дело.</p></div>' +
      '<div class="stats">' +
        '<div class="stat"><span class="stat__value">' + passed + '/' + CASES.length + '</span><span class="stat__label">засчитано</span></div>' +
        '<div class="stat"><span class="stat__value">' + (avg !== null ? avg : '—') + '</span><span class="stat__label">средний балл</span></div>' +
        '<div class="stat"><span class="stat__value">' + pct + '%</span><span class="stat__label">прогресс</span></div>' +
      '</div></div>' +
      '<div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pct + '"><span style="width:' + pct + '%"></span></div>' +
      agentHtml +
      planerkaHtml +
      badgesHtml +
      (state.demo ? '<div class="banner banner--amber">Демо-режим: все дела открыты для проверки. Прогресс сохраняется как обычно.</div>' : '') +
      '<div class="case-list">' + cards + '</div>' +
      '<div class="hub-foot">' +
        '<button class="btn btn--ghost" data-action="go-help">Как играть</button>' +
        '<button class="btn btn--ghost" data-action="export-progress">Скачать прогресс (JSON)</button>' +
        '<label class="btn btn--ghost btn--file">Загрузить прогресс<input type="file" accept=".json,application/json" data-action="import-progress-file" hidden></label>' +
        '<button class="btn btn--ghost" data-action="go-title">На титульный экран</button>' +
        '<button class="btn btn--ghost" data-action="go-profiles">Профили смены</button>' +
        '<button class="btn btn--ghost" data-action="exit-game">Выход из игры</button>' +
        '<button class="textlink textlink--danger" data-action="reset-progress">Сбросить прогресс</button>' +
      '</div>';
  }

  function renderHelp() {
    return '<section class="help">' +
      '<button class="backlink" data-action="help-back">← Назад</button>' +
      '<div class="eyebrow">Инструкция</div>' +
      '<h1>Как играть</h1>' +
      '<div class="help__card">' +
        '<h3>1. Изучите дело</h3><p>В каждой папке — четыре вкладки: клиент, операции, документы и пресса. Читайте факты и ищите то, что настораживает: несоответствия, сокрытие владельцев, давление, странные суммы и контрагентов.</p>' +
        '<h3>2. Отмечайте красные флаги</h3><p>Нажмите на карточку факта или на кнопку «Отметить флагом». Факт попадёт в «Досье улик». Если ошиблись — нажмите ещё раз или уберите его из досье крестиком. Среди фактов есть нейтральные: отмечать их не нужно.</p>' +
        '<h3>3. Примите решение</h3><p>Когда закончите анализ, нажмите «Перейти к решению» и выберите один из четырёх вариантов. Решение нельзя изменить до конца разбора, но дело можно переиграть.</p>' +
        '<h3>4. Прочитайте разбор</h3><p>Вы увидите, чем обернулось решение, какие флаги нашли, какие пропустили и какие отметили зря, а также реальную историю, которая легла в основу дела.</p>' +
      '</div>' +
      '<div class="help__card">' +
        '<h3>Баллы</h3>' +
        '<ul>' +
          '<li>Красные флаги: до <strong>60</strong> баллов пропорционально числу найденных (если флагов шесть, каждый даёт +10).</li>' +
          '<li>Нейтральный факт, отмеченный как флаг: <strong>−5</strong> баллов за каждый.</li>' +
          '<li>Решение: <strong>+40</strong> — верное, <strong>+20</strong> — допустимое, <strong>0</strong> — ошибочное.</li>' +
          '<li>Дело засчитано, если решение не ошибочное и итог <strong>≥ 60</strong>. Тогда открывается следующее дело.</li>' +
        '</ul>' +
        '<p class="muted">Ранги: 90–100 — S «Старший аналитик», 75–89 — A «Надёжный сотрудник», 60–74 — B «Стажёр под присмотром», меньше 60 — C «Нужно переобучение».</p>' +
        '<p class="muted">Сложность выбирается на титульном экране: «Стажёр» — ложная тревога −2 балла и подсказка наставника раскрыта; «Аналитик» — классические правила (−5); «Эксперт» — −8 баллов и подсказка скрыта.</p>' +
      '</div>' +
      '<div class="help__card">' +
        '<h3>Развитие и опыт</h3>' +
        '<p>В разделе «Развитие» ваша карьера в банке «Меридиан» растёт вместе с навыками. За засчитанное дело начисляется <strong>100 + баллы</strong> опыта (XP), за попытку — половина баллов; значки и выполненные задания смены тоже дают XP.</p>' +
        '<ul>' +
          '<li>Опыт повышает <strong>грейд</strong>: Стажёр → Младший аналитик → Аналитик → Старший аналитик → Ведущий аналитик → Начальник смены → Руководитель мониторинга.</li>' +
          '<li><strong>Задания смены</strong> — конкретные цели (найти 5/15/30 флагов, засчитать 3/5/10 дел, выбрать верное решение в 3 делах и другие).</li>' +
          '<li><strong>Достижения</strong> — значки за особые успехи, каждый приносит дополнительный опыт.</li>' +
          '<li><strong>Навыки аналитика</strong> — внимательность, точность, качество решений и результативность. Экран «Развитие» подсказывает зону роста.</li>' +
        '</ul>' +
      '</div>' +
      '<div class="help__card">' +
        '<h3>Аккаунт и перенос на телефон</h3>' +
        '<p>В «Развитии» можно привязать аккаунт: указать имя или позывной — игра присвоит табельный номер. Аккаунт, прогресс, опыт и значки хранятся только на устройстве.</p>' +
        '<p>Чтобы продолжить на iPhone или Android, откройте <strong>«Перенос на телефон»</strong>, скопируйте <strong>код переноса</strong> (начинается с RF1.) и вставьте его на телефоне. Либо скачайте файл прогресса JSON и загрузите его на другом устройстве. Лучшие результаты объединяются.</p>' +
      '</div>' +
      '<div class="help__card">' +
        '<h3>Справочник, почта и заметки</h3>' +
        '<ul>' +
          '<li><strong>Справочник терминов</strong> (ссылка в шапке или кнопка на планёрке) — короткие определения ПОД/ФТ, KYC, EDD, бенефициара, транзита, дропперства и других понятий. Внутри есть поиск.</li>' +
          '<li><strong>Почта</strong> — входящие письма от руководства, коллег и службы внутреннего контроля. Новые письма появляются по мере прохождения смены; счётчик непрочитанных виден в шапке и на планёрке.</li>' +
          '<li><strong>Рабочий блокнот</strong> в деле — заметки по каждому делу («что настораживает», «что проверить»). Сохраняются автоматически и подставляются при возврате к делу.</li>' +
          '<li><strong>Планёрка</strong> в журнале дел — утренняя сводка: непрочитанные письма, следующее дело в работе и быстрый переход к справочнику.</li>' +
        '</ul>' +
      '</div>' +
      '<div class="help__card">' +
        '<h3>Уровни сложности, знания и сноски</h3>' +
        '<ul>' +
          '<li><strong>Сложность</strong> выбирается на титульном экране: «Стажёр» — ложная тревога −2 балла и подсказка наставника раскрыта; «Аналитик» — классические правила (−5); «Эксперт» — −8 баллов и подсказка скрыта. Сложность сохраняется и видна в разборе.</li>' +
          '<li><strong>Знания</strong> — 10 карточек, по одной на каждое разобранное дело: что произошло, почему это произошло с точки зрения экономики, как распознать схему и куда смотреть дальше. Счётчик квалификации есть в «Развитии».</li>' +
          '<li><strong>Сноски к решению</strong> — на экране решения и в разборе есть ссылки на внутренний справочник и на официальные сайты (Банк России, Росфинмониторинг, FATF, FinCEN, SEC и другие). Внешние страницы открываются на сайтах источников и не копируются в игру.</li>' +
        '</ul>' +
      '</div>' +
      '<div class="help__card">' +
        '<h3>Важно</h3>' +
        '<p>Все компании, банки, персонажи и публикации в делах вымышлены. Реальные события упоминаются только в разборе после дела, с источниками. Игра не является юридической консультацией или инструкцией по ПОД/ФТ: проверяйте действующую редакцию 115-ФЗ и нормативные акты Банка России.</p>' +
        '<p>Прогресс хранится только в этом браузере (localStorage) и никуда не отправляется.</p>' +
      '</div>' +
      '<div class="help__card">' +
        '<h3>Телефон и установка</h3>' +
        '<p>Игра работает в браузере и устанавливается как приложение (PWA). На Android откройте адрес игры в Chrome и выберите «Установить приложение» (или меню → «Добавить на главный экран»). На iPhone откройте адрес в Safari, нажмите «Поделиться» → «На экран “Домой”». Для установки нужен адрес сайта (https), а не файл с диска: как бесплатно выложить игру, написано в <code>docs/INSTALL_MOBILE.md</code>.</p>' +
        '<p>На компьютере игру можно запускать ярлыком «Красный флаг» на рабочем столе. Прогресс переносится между устройствами через «Скачать прогресс» / «Загрузить прогресс» в журнале дел.</p>' +
      '</div>' +
      '<button class="btn btn--primary" data-action="help-back">Понятно</button>' +
    '</section>';
  }

  function renderBrief() {
    var c = getCase(state.caseId);
    if (!c) return '<p>Дело не найдено.</p>';
    var fields = c.client.fields.map(function (f) {
      return '<div class="idcard__row"><dt>' + esc(f.label) + '</dt><dd>' + esc(f.value) + '</dd></div>';
    }).join("");
    var draft = getDraft(c.id);
    var draftN = draftFlagsCount(draft);
    var ctaHtml = draft
      ? '<div class="brief__cta">' +
          '<button class="btn btn--primary btn--lg" data-action="start-case" data-id="' + esc(c.id) + '">Продолжить разбор →</button>' +
          '<button class="btn btn--ghost btn--lg" data-action="restart-case" data-id="' + esc(c.id) + '">Начать заново</button>' +
        '</div>' +
        '<p class="note note--blue">Сохранённый черновик: отмечено флагов — <strong>' + draftN + '</strong>' + (draft.decisionId ? ', решение уже выбрано' : '') + '. Прогресс восстанавливается с того же места.</p>'
      : '<button class="btn btn--primary btn--lg" data-action="start-case" data-id="' + esc(c.id) + '">Начать разбор →</button>';
    return '<button class="backlink" data-action="go-hub">← Все дела</button>' +
      '<div class="brief">' +
        '<div class="brief__main">' +
          '<div class="eyebrow">' + esc(c.caseNo) + ' · ' + esc(c.date) + '</div>' +
          '<h1>' + esc(c.title) + '</h1>' +
          '<p class="lead">' + esc(c.subtitle) + '</p>' +
          '<div class="brief__chips">' +
            '<span class="chip chip--amber">' + esc(c.theme) + '</span>' +
            '<span class="chip">' + esc(c.difficulty) + '</span>' +
            '<span class="chip">' + esc(c.inspiredBy) + '</span>' +
          '</div>' +
          '<div class="prose">' + c.intro.map(function (p) { return '<p>' + esc(p) + '</p>'; }).join("") + '</div>' +
          '<div class="mission"><span class="mission__label">Задача</span><p>' + esc(c.mission) + '</p></div>' +
          ctaHtml +
        '</div>' +
        '<aside class="brief__side">' +
          '<div class="idcard">' +
            '<div class="idcard__label">Досье клиента</div>' +
            '<div class="idcard__name">' + esc(c.client.name) + '</div>' +
            '<div class="idcard__role">' + esc(c.client.role) + '</div>' +
            '<dl class="idcard__fields">' + fields + '</dl>' +
          '</div>' +
          '<div class="note">В деле <strong>' + c.evidence.length + '</strong> фактов. Красные флаги не подсвечены — отмечайте их сами. Среди фактов есть нейтральные.</div>' +
          '<div class="note">Черновик сохраняется автоматически: если закрыть вкладку или телефон, разбор можно продолжить с того же места.</div>' +
        '</aside>' +
      '</div>';
  }

  function renderClientFacts(c) {
    return '<dl class="facts">' + c.client.fields.map(function (f) {
      return '<div class="facts__row"><dt>' + esc(f.label) + '</dt><dd>' + esc(f.value) + '</dd></div>';
    }).join("") + '</dl>';
  }

  function renderEvidenceCard(e, flagged) {
    var on = flagged.indexOf(e.id) !== -1;
    return '<article class="evidence' + (on ? ' is-flagged' : '') + '" data-action="toggle-flag" data-id="' + esc(e.id) + '">' +
      '<div class="evidence__top">' + pillsForEvidence(e) +
        '<button class="flag-btn' + (on ? ' is-on' : '') + '" data-action="toggle-flag" data-id="' + esc(e.id) + '" aria-pressed="' + (on ? 'true' : 'false') + '" aria-label="' + (on ? 'Снять отметку красного флага: ' : 'Отметить как красный флаг: ') + esc(e.title) + '">' +
          flagSvg() + '<span>' + (on ? 'Красный флаг' : 'Отметить флагом') + '</span>' +
        '</button>' +
      '</div>' +
      '<h3>' + esc(e.title) + '</h3>' +
      '<p>' + esc(e.detail) + '</p>' +
      (on ? '<p class="evidence__feedback" aria-live="polite">' + flagSvg() + '<span>Добавлено в досье. Нажмите, чтобы снять отметку.</span></p>' : '') +
    '</article>';
  }

  function renderCase() {
    var c = getCase(state.caseId);
    if (!c) return '<p>Дело не найдено.</p>';
    var tab = state.tab;
    var list = evidenceFor(c, tab);
    var flagged = state.flagged;
    var tabsHtml = TAB_DEFS.map(function (t) {
      var count = evidenceFor(c, t.key).length;
      var marked = evidenceFor(c, t.key).some(function (e) { return flagged.indexOf(e.id) !== -1; });
      return '<button class="tab' + (t.key === tab ? ' is-active' : '') + '" role="tab" aria-selected="' + (t.key === tab ? 'true' : 'false') + '" data-action="set-tab" data-tab="' + t.key + '">' +
        esc(t.label) + ' <span class="tab__count">' + count + '</span>' + (marked ? '<span class="tab__dot" aria-hidden="true"></span>' : '') +
      '</button>';
    }).join("");

    var cards = list.map(function (e) { return renderEvidenceCard(e, flagged); }).join("");
    var dossierItems = flagged.map(function (id) {
      var e = null;
      c.evidence.forEach(function (x) { if (x.id === id) e = x; });
      if (!e) return "";
      return '<li class="dossier__item"><span class="dossier__title">' + esc(e.title) + '</span>' +
        '<button class="dossier__remove" data-action="toggle-flag" data-id="' + esc(e.id) + '" aria-label="Убрать из досье: ' + esc(e.title) + '">×</button></li>';
    }).join("");

    var tabNote = c.tabs && c.tabs[tab] ? c.tabs[tab] : "";
    var dossierEmpty = '<p class="dossier__empty">Пока пусто. Отмечайте факты, которые вас настораживают.</p>';
    var dossierList = dossierItems ? '<ul class="dossier__list">' + dossierItems + '</ul>' : dossierEmpty;
    var decisionLabel = flagged.length ? 'Перейти к решению' : 'Принять решение';
    var sheetHtml = state.sheetOpen
      ? '<div class="sheet-backdrop" data-action="close-sheet"></div>' +
        '<section class="sheet" role="dialog" aria-modal="true" aria-label="Досье улик">' +
          '<div class="sheet__head"><span class="dossier__head"><span>Досье улик</span><span class="dossier__count">' + flagged.length + '</span></span>' +
          '<button class="sheet__close" data-action="close-sheet" aria-label="Закрыть досье">×</button></div>' +
          '<p class="dossier__hint">Сюда попадают отмеченные факты. За ложные флаги — минус баллы.</p>' +
          dossierList +
          '<button class="btn btn--primary btn--block" data-action="go-decision">' + decisionLabel + ' →</button>' +
        '</section>'
      : "";

    return '<div class="case-head">' +
        '<div class="case-head__row">' +
          '<button class="backlink" data-action="go-hub">← Все дела</button>' +
          '<button class="textlink textlink--danger" data-action="reset-case" type="button">Сбросить дело</button>' +
        '</div>' +
        '<div class="eyebrow">' + esc(c.caseNo) + ' · ' + esc(c.date) + ' · ' + esc(c.difficulty) + '</div>' +
        '<h1>' + esc(c.title) + '</h1>' +
        '<p class="lead">' + esc(c.subtitle) + '</p>' +
      '</div>' +
      renderSteps(0) +
      '<div class="case-layout">' +
        '<div class="case-main" id="case-main">' +
          '<div class="client-strip">' +
            '<div class="client-strip__label">Клиент</div>' +
            '<div class="client-strip__name">' + esc(c.client.name) + '</div>' +
            '<div class="client-strip__summary">' + esc(c.client.summary) + '</div>' +
          '</div>' +
          '<div class="tabs" role="tablist" aria-label="Разделы дела">' + tabsHtml + '</div>' +
          (tabNote ? '<p class="tab-note">' + esc(tabNote) + '</p>' : '') +
          (tab === "client" ? '<div class="client-facts"><div class="client-facts__label">Анкета клиента</div>' + renderClientFacts(c) + '</div>' : '') +
          '<div class="evidence-list">' + cards + '</div>' +
          '<p class="case-hint">Нажмите на карточку или на кнопку «Отметить флагом», если считаете факт красным флагом. Ошибочную отметку можно снять. Клавиши 1–4 переключают вкладки.</p>' +
          (difficultyCfg().hint === "hidden"
            ? '<p class="case-hint case-hint--expert">Режим «Эксперт»: подсказка наставника скрыта — проверьте каждую вкладку внимательно.</p>'
            : '<details class="mentor"' + (difficultyCfg().hint === "expanded" ? ' open' : '') + '><summary>Подсказка наставника</summary>' +
                '<ul class="mentor__list">' +
                  '<li>Совпадают ли суммы и частота операций с тем, что клиент рассказывал о своём бизнесе?</li>' +
                  '<li>Есть ли у каждой операции понятный экономический смысл: товар, услуга, договор?</li>' +
                  '<li>Кто настоящий владелец компании и не спрятан ли он за цепочкой фирм?</li>' +
                  '<li>Не противоречат ли друг другу анкета, документы и выписка?</li>' +
                  '<li>Что настораживает в открытых источниках и внутренних заметках?</li>' +
                '</ul>' +
              '</details>') +
          '<details class="case-notes"' + (noteForCase(save, c.id) ? ' open' : '') + '>' +
            '<summary>Рабочий блокнот</summary>' +
            '<textarea class="case-notes__area" data-role="case-note" data-case="' + esc(c.id) + '" rows="4" maxlength="4000" placeholder="Что настораживает? Кого проверить? Какие документы запросить?">' + esc(noteForCase(save, c.id)) + '</textarea>' +
            '<p class="case-notes__hint">Заметки по делу сохраняются автоматически и доступны только вам.</p>' +
          '</details>' +
        '</div>' +
        '<aside class="dossier" id="dossier" aria-label="Досье улик">' +
          '<div class="dossier__head"><span>Досье улик</span><span class="dossier__count">' + flagged.length + '</span></div>' +
          '<p class="dossier__hint">Сюда попадают отмеченные факты. За ложные флаги — минус баллы.</p>' +
          dossierList +
          '<button class="btn btn--primary btn--block" data-action="go-decision">' + decisionLabel + ' →</button>' +
        '</aside>' +
      '</div>' +
      '<div class="mobile-bar">' +
        '<button class="mobile-bar__dossier" data-action="open-sheet" aria-haspopup="dialog" aria-expanded="' + (state.sheetOpen ? 'true' : 'false') + '">' +
          '<span class="mobile-bar__count">' + flagSvg() + ' Досье: <strong>' + flagged.length + '</strong></span>' +
          '<span class="mobile-bar__more">Открыть ▴</span>' +
        '</button>' +
        '<button class="btn btn--primary" data-action="go-decision">К решению →</button>' +
      '</div>' +
      sheetHtml;
  }

  function renderDecision() {
    var c = getCase(state.caseId);
    if (!c) return '<p>Дело не найдено.</p>';
    var selected = state.decisionId;
    var options = c.decision.options.map(function (o, i) {
      var on = selected === o.id;
      return '<button class="option' + (on ? ' is-selected' : '') + '" data-action="select-decision" data-id="' + esc(o.id) + '" aria-pressed="' + (on ? 'true' : 'false') + '">' +
        '<span class="option__key" aria-hidden="true">' + (i + 1) + '</span>' +
        '<span class="option__radio" aria-hidden="true"></span>' +
        '<span class="option__body"><strong>' + esc(o.label) + '</strong><span>' + esc(o.text) + '</span></span>' +
      '</button>';
    }).join("");
    var flaggedTitles = state.flagged.map(function (id) {
      var e = null;
      c.evidence.forEach(function (x) { if (x.id === id) e = x; });
      return e ? '<span class="chip chip--red">' + esc(e.title) + '</span>' : "";
    }).join("");
    var decCard = knowledgeCardFor(c.id);
    var refsTerms = knowledgeTermsHtml(decCard);
    var refsLinks = knowledgeLinksHtml(decCard);
    var refsHtml = (refsTerms || refsLinks)
      ? '<aside class="decision-refs" aria-label="Сноски и источники для решения">' +
          '<div class="decision-refs__title">Сноски для решения <span>внутренний справочник и официальные сайты</span></div>' +
          (refsTerms ? '<div class="decision-refs__row"><span class="decision-refs__label">В игре</span><span class="decision-refs__items">' + refsTerms + '</span></div>' : '') +
          (refsLinks ? '<div class="decision-refs__row"><span class="decision-refs__label">На сайтах</span><span class="decision-refs__items">' + refsLinks + '</span></div>' : '') +
          '<p class="decision-refs__note">Внешние ссылки открываются на сайтах источников; игра не копирует чужие материалы.</p>' +
        '</aside>'
      : "";
    return '<section class="decision">' +
      '<button class="backlink" data-action="go-case">← Вернуться к делу</button>' +
      renderSteps(1) +
      '<div class="eyebrow">' + esc(c.caseNo) + ' · Решение</div>' +
      '<h1>' + esc(c.decision.question) + '</h1>' +
      '<div class="decision__flags">' +
        '<div class="decision__flags-label">Отмечено флагов: <strong>' + state.flagged.length + '</strong></div>' +
        (flaggedTitles ? '<div class="decision__chips">' + flaggedTitles + '</div>' : '<p class="muted">Вы не отметили ни одного факта. Без улик решение вряд ли будет засчитано.</p>') +
      '</div>' +
      refsHtml +
      '<div class="options" role="group" aria-label="Варианты решения">' + options + '</div>' +
      '<button class="btn btn--primary btn--lg" data-action="submit-decision"' + (selected ? '' : ' disabled') + '>Принять решение</button>' +
      '<p class="decision__kbd"><kbd>1</kbd>–<kbd>4</kbd> выбрать вариант · <kbd>Enter</kbd> принять решение · <kbd>Esc</kbd> вернуться к делу</p>' +
      '<p class="decision__note">После принятия решения изменить его будет нельзя. Дело можно будет переиграть после разбора. Черновик сохраняется автоматически.</p>' +
    '</section>';
  }

  function reviewStatus(e, r) {
    var flagged = r.flagged.indexOf(e.id) !== -1;
    if (e.flag && flagged) return { cls: "found", label: "Найдено верно" };
    if (e.flag && !flagged) return { cls: "missed", label: "Пропущенный флаг" };
    if (!e.flag && flagged) return { cls: "wrong", label: "Ложная тревога" };
    return { cls: "ok", label: "Верно не отмечено" };
  }

  function renderDebrief() {
    var c = getCase(state.caseId);
    var r = state.lastResult;
    if (!c || !r) return '<p>Нет данных разбора. <button class="btn btn--primary" data-action="go-hub">К делам</button></p>';
    var option = null;
    c.decision.options.forEach(function (o) { if (o.id === r.decisionId) option = o; });
    var idx = caseIndex(c.id);
    var next = CASES[idx + 1] || null;
    var best = save.results[c.id];
    var credited = !!(best && best.passed);
    var verdictLabel = VERDICT_LABELS[r.verdict] || "Решение";
    var totalFlags = c.evidence.filter(function (e) { return e.flag; }).length;
    var kc = knowledgeCardFor(c.id);

    var reviewCounts = { all: c.evidence.length, found: 0, missed: 0, wrong: 0, ok: 0 };
    var review = c.evidence.map(function (e) {
      var st = reviewStatus(e, r);
      reviewCounts[st.cls] = (reviewCounts[st.cls] || 0) + 1;
      return '<article class="review-item review-item--' + st.cls + '" data-review-status="' + st.cls + '">' +
        '<div class="review-item__top"><span class="pill pill--' + esc(e.tab) + '">' + esc(e.kind) + '</span><span class="status status--' + st.cls + '">' + st.label + '</span></div>' +
        '<h4>' + esc(e.title) + '</h4>' +
        '<p class="review-item__detail">' + esc(e.detail) + '</p>' +
        '<p class="review-item__explain"><strong>Разбор:</strong> ' + esc(e.explain) + '</p>' +
      '</article>';
    }).join("");

    var sources = (c.debrief.sources || []).map(function (s) {
      return '<li><a href="' + esc(s.url) + '" target="_blank" rel="noopener noreferrer">' + esc(s.label) + ' ↗</a></li>';
    }).join("");

    var actions = "";
    if (credited && next) {
      actions += '<button class="btn btn--primary btn--lg" data-action="open-brief" data-id="' + esc(next.id) + '">Следующее дело: ' + esc(next.title) + ' →</button>';
    }
    if (!credited) {
      actions += '<button class="btn btn--primary btn--lg" data-action="retry-case">Переиграть дело ↻</button>';
    } else {
      actions += '<button class="btn btn--ghost" data-action="retry-case">Переиграть ↻</button>';
    }
    actions += '<button class="btn btn--ghost" data-action="share-result">Поделиться результатом</button>';
    actions += '<button class="btn btn--ghost" data-action="go-hub">К журналу дел</button>';

    var creditedNote = "";
    if (credited && !r.passed) {
      creditedNote = '<p class="note note--green">Дело уже засчитано ранее: лучший результат ' + best.score + ' (' + esc(best.rankLabel) + ') сохранён в журнале. Эта попытка его не улучшила.</p>';
    } else if (credited && best && best.score > r.score) {
      creditedNote = '<p class="note">Лучший результат по делу: ' + best.score + ' (' + esc(best.rankLabel) + '). Он сохранён в журнале.</p>';
    } else if (!r.passed) {
      creditedNote = '<p class="note note--amber">Дело пока не засчитано. Чтобы открыть следующее, нужно набрать ≥ 60 баллов и выбрать верное или допустимое решение.</p>';
    }
    if (credited && !next) {
      creditedNote += '<p class="note note--green">Это последнее дело журнала: все дела пройдены. Разбор любого дела можно открыть из журнала дел.</p>';
    }

    var filterDefs = [
      { key: "all", label: "Все" },
      { key: "found", label: "Найдено" },
      { key: "missed", label: "Пропущено" },
      { key: "wrong", label: "Ложные" },
      { key: "ok", label: "Верно снято" }
    ];
    var filterHtml = '<div class="review-filter" role="group" aria-label="Фильтр улик по статусу">' + filterDefs.map(function (f) {
      if (f.key !== "all" && !reviewCounts[f.key]) return "";
      return '<button class="review-filter__btn' + (f.key === "all" ? ' is-active' : '') + '" data-action="filter-review" data-filter="' + f.key + '" aria-pressed="' + (f.key === "all" ? 'true' : 'false') + '">' +
        f.label + ' <span class="review-filter__n">' + reviewCounts[f.key] + '</span></button>';
    }).join("") + '</div>';

    // Конфетти за засчитанное дело (только оформление, не влияет на текст и логику).
    var confetti = "";
    if (r.passed) {
      var colors = ["#ff385c", "#ff7a45", "#2dd4a7", "#38bdf8", "#fbbf24", "#a78bfa"];
      var pieces = [];
      for (var ci = 0; ci < 22; ci++) {
        var px = 4 + (ci * 4.4) % 92;
        var pd = ((ci % 7) * 0.055).toFixed(2);
        pieces.push('<i style="--x:' + px.toFixed(1) + '%;--d:' + pd + 's;--c:' + colors[ci % colors.length] + ';--r:' + ((ci * 47) % 180) + 'deg"></i>');
      }
      confetti = '<div class="fx-confetti" aria-hidden="true">' + pieces.join("") + '</div>';
    }

    return '<section class="debrief">' +
      '<button class="backlink" data-action="go-hub">← К журналу дел</button>' +
      renderSteps(2) +
      '<div class="result-card result-card--' + r.verdict + '">' +
        confetti +
        '<div class="result-card__left">' +
          '<div class="eyebrow">' + esc(c.caseNo) + ' · Разбор · ' + esc(difficultyCfg().label) + '</div>' +
          '<h1>' + esc(c.title) + '</h1>' +
          '<span class="verdict verdict--' + r.verdict + '">' + esc(verdictLabel) + '</span>' +
          '<p class="result-card__consequence">' + esc(option ? option.consequence : "") + '</p>' +
        '</div>' +
        '<div class="result-card__score">' +
          '<div class="score" style="--pct:' + r.score + '"><span class="score__num">' + r.score + '</span><span class="score__max">/100</span></div>' +
          '<div class="score__rank">' + esc(r.rankCode) + ' · ' + esc(r.rankLabel) + '</div>' +
          '<div class="score__status ' + (r.passed ? 'is-passed' : 'is-failed') + '">' + (r.passed ? 'Дело засчитано' : 'Дело не засчитано') + '</div>' +
          '<div class="score__xp">+' + caseXp(r) + ' XP за дело</div>' +
        '</div>' +
      '</div>' +
      creditedNote +
      (kc && r.passed ? '<div class="knowledge-unlock">' +
        '<span class="knowledge-unlock__badge">Новое знание</span>' +
        '<strong>«' + esc(kc.title) + '»</strong>' +
        '<span class="knowledge-unlock__text">Карточка добавлена в «Знания»: что произошло, почему это произошло и куда смотреть дальше.</span>' +
        '<button class="btn btn--ghost btn--sm" data-action="open-knowledge" data-id="' + esc(kc.id) + '">Открыть карточку →</button>' +
      '</div>' : '') +
      '<div class="breakdown">' +
        '<div class="break-cell"><span>Найдено флагов</span><strong>' + r.correct.length + ' из ' + totalFlags + '</strong><em>+' + r.flagPoints + '</em></div>' +
        '<div class="break-cell"><span>Ложные тревоги</span><strong>' + r.wrong.length + '</strong><em>−' + r.penalty + '</em></div>' +
        '<div class="break-cell"><span>Решение</span><strong>' + (r.verdict === "best" ? "верное" : r.verdict === "ok" ? "допустимое" : "ошибочное") + '</strong><em>+' + r.decisionPoints + '</em></div>' +
        '<div class="break-cell"><span>Итог</span><strong>' + r.score + ' / 100</strong><em>' + esc(r.rankCode) + '</em></div>' +
      '</div>' +
      '<div class="debrief__actions">' + actions + '</div>' +
      '<div class="debrief__grid">' +
        '<div class="card"><h3>Что было на самом деле</h3><p>' + esc(c.debrief.truth) + '</p></div>' +
        '<div class="card"><h3>Реальная история</h3><p>' + esc(c.debrief.realStory) + '</p>' +
          (sources ? '<div class="sources"><div class="sources__label">Источники</div><ul>' + sources + '</ul></div>' : '') +
        '</div>' +
        (kc ? '<div class="card card--wide card--why"><h3>Почему это произошло</h3><p>' + esc(kc.cause) + '</p>' +
          (kc.signs && kc.signs.length ? '<ul class="card__signs">' + kc.signs.map(function (sg) { return '<li>' + esc(sg) + '</li>'; }).join("") + '</ul>' : '') +
          '<div class="card__links"><div class="sources__label">Сноски: внутренний справочник и официальные сайты</div><div class="refs">' + knowledgeTermsHtml(kc) + knowledgeLinksHtml(kc) + '</div></div>' +
        '</div>' : '') +
        '<div class="card card--wide card--lesson"><h3>Урок</h3><p>' + esc(c.debrief.lesson) + '</p></div>' +
      '</div>' +
      '<h2 class="review-title">Разбор улик</h2>' +
      filterHtml +
      '<div class="review-list">' + review + '</div>' +
    '</section>';
  }

  // ---------- «Развитие»: карьера, XP, навыки, задания, достижения (v0.6) ----------
  function renderCareer() {
    var xp = totalXpFor(save);
    var parts = xpPartsFor(save);
    var gi = gradeInfoFor(xp);
    var sk = skillStatsFor(save);
    var prof = save.profile || { name: "", id: "", createdAt: "" };
    var earnedAch = earnedAchievements(save);
    var earnedTask = earnedTasks(save);

    var gradeLadder = '<ol class="grade-ladder" aria-label="Карьерная лестница">' + GRADES.map(function (g, i) {
      var cls = i < gi.index ? "is-done" : (i === gi.index ? "is-current" : "");
      return '<li class="grade-ladder__item ' + cls + '">' +
        '<span class="grade-ladder__dot" aria-hidden="true">' + (i < gi.index ? "✓" : (i + 1)) + '</span>' +
        '<span class="grade-ladder__label">' + esc(g.label) + '</span>' +
        '<span class="grade-ladder__xp">' + g.min + ' XP</span></li>';
    }).join("") + '</ol>';

    var createdLabel = "";
    if (prof.createdAt) {
      var d = new Date(prof.createdAt);
      if (!isNaN(d.getTime())) {
        var dd = d.getDate() < 10 ? "0" + d.getDate() : "" + d.getDate();
        var mm = (d.getMonth() + 1) < 10 ? "0" + (d.getMonth() + 1) : "" + (d.getMonth() + 1);
        createdLabel = dd + "." + mm + "." + d.getFullYear();
      }
    }

    var accountHtml = '<section class="agent-card">' +
      '<div class="agent-card__head">' +
        '<div class="agent-strip__avatar agent-strip__avatar--lg" aria-hidden="true">' + esc((prof.name || "С").slice(0, 1).toUpperCase()) + '</div>' +
        '<div class="agent-card__id">' +
          '<div class="eyebrow">Личное дело сотрудника</div>' +
          (prof.name
            ? '<h2>' + esc(prof.name) + '</h2><p class="agent-card__meta">' + (prof.id ? 'Табельный номер ' + esc(prof.id) : 'Без табельного номера') + (createdLabel ? ' · в банке с ' + createdLabel : '') + '</p>'
            : '<h2>Аккаунт не привязан</h2><p class="agent-card__meta">Укажите имя или позывной — так вас будет видно в журнале смены и при переносе на телефон.</p>') +
        '</div>' +
      '</div>' +
      '<div class="account-form">' +
        '<label class="account-form__label" for="rf-account-name">' + (prof.name ? 'Изменить имя сотрудника' : 'Имя или позывной') + '</label>' +
        '<div class="account-form__row">' +
          '<input class="account-input" id="rf-account-name" data-role="account-name" type="text" maxlength="32" autocomplete="nickname" placeholder="Например: Алексей" value="' + esc(prof.name) + '">' +
          '<button class="btn ' + (prof.name ? 'btn--ghost' : 'btn--primary') + ' btn--sm" data-action="bind-account">' + (prof.name ? 'Сохранить имя' : 'Привязать аккаунт') + '</button>' +
          (prof.name ? '<button class="textlink textlink--danger" data-action="unbind-account">Отвязать</button>' : '') +
        '</div>' +
        '<p class="note">Аккаунт хранится на этом устройстве вместе с прогрессом и опытом. Чтобы перенести его на iPhone, откройте <button class="textlink" data-action="go-transfer">«Перенос на телефон»</button> — там есть код переноса.</p>' +
      '</div>' +
    '</section>';

    var gradeHtml = '<section class="grade-card">' +
      '<div class="grade-card__top">' +
        '<div><div class="eyebrow">Грейд и опыт</div><h2>' + esc(gi.grade.label) + '</h2></div>' +
        '<div class="grade-card__xp"><strong>' + xp + '</strong><span>XP</span></div>' +
      '</div>' +
      '<div class="xp-bar xp-bar--lg" role="progressbar" aria-label="Опыт до следующего грейда" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + gi.pct + '"><span style="width:' + gi.pct + '%"></span></div>' +
      '<p class="grade-card__next">' + (gi.next ? 'До грейда «' + esc(gi.next.label) + '» осталось <strong>' + gi.toNext + ' XP</strong>' : 'Вы на максимальном грейде — отличная работа!') + '</p>' +
      '<p class="grade-card__break">Опыт: за дела — <strong>' + parts.cases + '</strong> · за значки — <strong>' + parts.achievements + '</strong> · за задания — <strong>' + parts.tasks + '</strong>. За засчитанное дело: 100 + баллы (максимум 200 XP), за попытку — половина баллов.</p>' +
      gradeLadder +
    '</section>';

    function skillRow(label, val, desc) {
      return '<div class="skill">' +
        '<div class="skill__head"><span>' + label + '</span><strong>' + val + '%</strong></div>' +
        '<div class="skill__bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + val + '"><span style="width:' + val + '%"></span></div>' +
        '<p class="skill__desc">' + desc + '</p>' +
      '</div>';
    }
    var skillDefs = [
      { key: "attention", label: "Внимательность", val: sk.attention, desc: "Доля найденных красных флагов от всех, что были в разобранных делах.", tip: "Отмечайте все подозрительные факты: часть красных флагов ещё не найдена." },
      { key: "accuracy", label: "Точность", val: sk.accuracy, desc: "Доля верных отметок среди всех — без ложных тревог.", tip: "Снижайте ложные тревоги: прежде чем отмечать факт, найдите в нём конкретный признак риска." },
      { key: "judgement", label: "Качество решений", val: sk.judgement, desc: "Верное решение — 100%, допустимое — 60%, ошибочное — 0%.", tip: "Внимательнее выбирайте решение: верное действие даёт максимум опыта и сохраняет зачёт." },
      { key: "result", label: "Результативность", val: sk.result, desc: "Средний балл по разобранным делам.", tip: "Переигрывайте дела, чтобы повысить средний балл и открыть новые грейды." }
    ];
    var lowest = null;
    skillDefs.forEach(function (d) { if (!lowest || d.val < lowest.val) lowest = d; });
    var skillTip = sk.n === 0
      ? "Пройдите первое дело — здесь появится карта ваших аналитических навыков."
      : (lowest.val >= 90
        ? "Отличный уровень: все аналитические навыки выше 90%. Поддерживайте планку на новых делах — и следите за точностью."
        : "Зона роста: «" + lowest.label + "». " + lowest.tip);
    var skillsHtml = '<section class="skills-card">' +
      '<div class="eyebrow">Аналитический склад ума</div>' +
      '<h2>Навыки аналитика</h2>' +
      skillDefs.map(function (d) { return skillRow(d.label, d.val, d.desc); }).join("") +
      '<p class="skill-tip">' + esc(skillTip) + '</p>' +
    '</section>';

    var tasksHtml = '<section class="career-card">' +
      '<div class="career-card__head"><div><div class="eyebrow">Задания смены</div><h2>Задания и опыт</h2></div><span class="career-card__count">' + earnedTask.length + ' из ' + TASKS.length + '</span></div>' +
      '<ul class="task-list">' + TASKS.map(function (t) {
        var on = !!(save.tasks && save.tasks[t.id]);
        return '<li class="task' + (on ? ' is-done' : '') + '" data-task="' + esc(t.id) + '">' +
          '<span class="task__check" aria-hidden="true">' + (on ? "✓" : "·") + '</span>' +
          '<span class="task__body"><strong>' + esc(t.label) + '</strong><em>' + esc(t.desc) + '</em></span>' +
          '<span class="task__xp">+' + t.points + ' XP</span></li>';
      }).join("") + '</ul>' +
    '</section>';

    var achHtml = '<section class="career-card">' +
      '<div class="career-card__head"><div><div class="eyebrow">Достижения</div><h2>Значки и награды</h2></div><span class="career-card__count">' + earnedAch.length + ' из ' + ACHIEVEMENTS.length + '</span></div>' +
      '<ul class="ach-list">' + ACHIEVEMENTS.map(function (a) {
        var on = !!(save.achievements && save.achievements[a.id]);
        return '<li class="ach' + (on ? ' is-on' : '') + '" data-ach-card="' + esc(a.id) + '">' +
          '<span class="ach__icon" aria-hidden="true">' + (on ? "★" : "☆") + '</span>' +
          '<span class="ach__body"><strong>' + esc(a.label) + '</strong><em>' + esc(a.desc) + '</em></span>' +
          '<span class="ach__xp">+' + a.points + ' XP</span></li>';
      }).join("") + '</ul>' +
    '</section>';

    var kUnlocked = knowledgeUnlockedFor(save);
    var knowHtml = '<section class="career-card knowledge-summary">' +
      '<div class="career-card__head"><div><div class="eyebrow">Знания</div><h2>Квалификация</h2></div><span class="career-card__count">' + kUnlocked.length + ' из ' + KNOWLEDGE.length + '</span></div>' +
      '<div class="xp-bar"><span style="width:' + Math.round((kUnlocked.length / KNOWLEDGE.length) * 100) + '%"></span></div>' +
      '<p class="org-card__lead">Каждое разобранное дело открывает карточку знаний: что произошло, почему это произошло с точки зрения экономики, как распознать схему и куда смотреть дальше — с внутренним справочником и сносками на официальные сайты.</p>' +
      '<button class="btn btn--ghost btn--sm" data-action="go-knowledge">Открыть знания →</button>' +
    '</section>';

    var orgHtml = '<section class="career-card org-card">' +
      '<div class="career-card__head"><div><div class="eyebrow">Устройство банка</div><h2>Как устроен «Меридиан»</h2></div><span class="career-card__count">7 подразделений</span></div>' +
      '<p class="org-card__lead">Вы работаете в отделе финансового мониторинга департамента комплаенс. Ваши решения читают внутренний контроль, кредитный комитет и правление — поэтому важны точность и обоснование.</p>' +
      '<ul class="org-list">' + ORG.map(function (o) {
        return '<li class="org' + (o.current ? ' is-current' : '') + '">' +
          '<span class="org__name">' + esc(o.name) + (o.current ? ' <span class="org__you">ваш отдел</span>' : '') + '</span>' +
          '<span class="org__role">' + esc(o.role) + '</span>' +
          '<span class="org__note">' + esc(o.note) + '</span>' +
        '</li>';
      }).join("") + '</ul>' +
    '</section>';

    return '<button class="backlink" data-action="go-hub">← В журнал дел</button>' +
      '<section class="career">' +
        '<div class="eyebrow">Банк «Меридиан» · отдел финансового мониторинга</div>' +
        '<h1>Развитие</h1>' +
        '<p class="lead">Растите внутри банка: выполняйте задания смены, получайте опыт, повышайте грейд и прокачивайте аналитические навыки.</p>' +
        '<div class="career-grid">' +
          '<div class="career-col">' + accountHtml + gradeHtml + '</div>' +
          '<div class="career-col">' + skillsHtml + '</div>' +
        '</div>' +
        tasksHtml +
        achHtml +
        knowHtml +
        orgHtml +
      '</section>';
  }

  // ---------- «Перенос на телефон»: код RF1. и файл (v0.6) ----------
  function renderTransfer() {
    var code = encodeTransfer(save);
    var xp = totalXpFor(save);
    var prof = save.profile || { name: "" };
    var summary = 'Дел засчитано: ' + passedCount() + ' из ' + CASES.length + ' · Опыт: ' + xp + ' XP' + (prof.name ? ' · Сотрудник: ' + esc(prof.name) : '') + ' · Значков: ' + Object.keys(save.achievements || {}).length + ' из ' + ACHIEVEMENTS.length;
    return '<button class="backlink" data-action="go-hub">← В журнал дел</button>' +
      '<section class="transfer">' +
        '<div class="eyebrow">Перенос прогресса · ПК → iPhone / Android</div>' +
        '<h1>Перенос на телефон</h1>' +
        '<p class="lead">Прогресс, аккаунт, опыт и достижения хранятся в игре на устройстве. Чтобы продолжить смену на iPhone, перенесите их одним из двух способов.</p>' +
        '<div class="transfer__grid">' +
          '<div class="transfer-card">' +
            '<h3><span class="transfer-card__num">1</span> Код переноса</h3>' +
            '<p class="transfer__note">Самый простой способ для iPhone: скопируйте код здесь, отправьте его себе (заметка, мессенджер) и вставьте на телефоне в разделе «Перенос».</p>' +
            '<textarea class="code-box" id="rf-transfer-code" readonly aria-label="Код переноса прогресса">' + esc(code) + '</textarea>' +
            '<div class="transfer__actions">' +
              '<button class="btn btn--primary" data-action="copy-transfer-code">Скопировать код</button>' +
              '<button class="btn btn--ghost" data-action="select-transfer-code">Выделить код</button>' +
            '</div>' +
            '<p class="transfer__summary">' + summary + '</p>' +
          '</div>' +
          '<div class="transfer-card">' +
            '<h3><span class="transfer-card__num">2</span> Вставить код с другого устройства</h3>' +
            '<p class="transfer__note">На ПК или телефоне откройте «Перенос», скопируйте код и вставьте сюда. Прогресс объединится с текущим: лучшие результаты, значки, задания и аккаунт сохранятся.</p>' +
            '<textarea class="code-box code-box--input" id="rf-transfer-input" placeholder="Вставьте сюда код, начинающийся с RF1.…" aria-label="Код переноса для загрузки"></textarea>' +
            '<div class="transfer__actions">' +
              '<button class="btn btn--primary" data-action="load-transfer-code">Загрузить прогресс из кода</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="transfer-card transfer-card--steps">' +
          '<h3>Как открыть игру на iPhone</h3>' +
          '<ol>' +
            '<li>Откройте адрес игры в <strong>Safari</strong> (если игра ещё не опубликована — см. <code>docs/INSTALL_MOBILE.md</code>; можно выложить папку на бесплатный хостинг).</li>' +
            '<li>Нажмите <strong>«Поделиться»</strong> → <strong>«На экран „Домой“»</strong> — игра появится как приложение.</li>' +
            '<li>Откройте «Развитие» или «Перенос на телефон», вставьте код с ПК и нажмите «Загрузить прогресс из кода».</li>' +
            '<li>Готово: дела, баллы, опыт, грейд, задания и значки продолжатся на телефоне.</li>' +
          '</ol>' +
          '<div class="transfer__actions">' +
            '<button class="btn btn--ghost" data-action="export-progress">Скачать прогресс (JSON)</button>' +
            '<label class="btn btn--ghost btn--file">Загрузить прогресс (JSON)<input type="file" accept=".json,application/json" data-action="import-progress-file" hidden></label>' +
          '</div>' +
        '</div>' +
        '<p class="note">Аккаунт и прогресс не отправляются на сервер: всё хранится только на устройстве. Код переноса содержит ваши результаты — не публикуйте его в открытых чатах.</p>' +
      '</section>';
  }

  // ---------- «Профили»: несколько независимых сохранений ----------
  function profileSummary(p) {
    var s = parseSave(readStorageRaw(storageKeyFor(p.id))) || defaultSave();
    var passed = passedCountFor(s);
    var xp = totalXpFor(s);
    var isActive = p.id === activeProfileId;
    var created = "";
    try {
      var d = new Date(p.createdAt);
      if (!isNaN(d.getTime())) {
        var dd = d.getDate() < 10 ? "0" + d.getDate() : "" + d.getDate();
        var mm = (d.getMonth() + 1) < 10 ? "0" + (d.getMonth() + 1) : "" + (d.getMonth() + 1);
        created = dd + "." + mm + "." + d.getFullYear();
      }
    } catch (e) { created = ""; }
    return {
      name: p.name,
      isActive: isActive,
      passed: passed,
      xp: xp,
      created: created,
      id: p.id
    };
  }
  function renderProfiles() {
    var rows = profilesRegistry.profiles.map(function (p) {
      var sum = profileSummary(p);
      return '<li class="profiles__item' + (sum.isActive ? ' is-active' : '') + '">' +
        '<div class="profiles__main">' +
          '<strong class="profiles__name">' + esc(sum.name) + '</strong>' +
          '<span class="profiles__meta">' + sum.passed + '/' + CASES.length + ' дел · ' + sum.xp + ' XP' + (sum.created ? ' · создан ' + sum.created : '') + '</span>' +
        '</div>' +
        (sum.isActive
          ? '<span class="profiles__badge">Профиль активен</span>'
          : '<button class="btn btn--ghost btn--sm" data-action="switch-profile" data-id="' + esc(sum.id) + '">Войти</button>') +
      '</li>';
    }).join("");
    return '<button class="backlink" data-action="go-hub">← В журнал дел</button>' +
      '<section class="profiles">' +
        '<div class="eyebrow">Компания «Меридиан» · управление сменами</div>' +
        '<h1>Профили</h1>' +
        '<p class="lead">Каждая папка — отдельная смена с собственным прогрессом: делами, опытом, значками, почтой и заметками. Переключение не смешивает данные.</p>' +
        '<ul class="profiles__list">' + rows + '</ul>' +
        '<div class="profiles__create">' +
          '<label class="profiles__label" for="rf-profile-name">Новый профиль</label>' +
          '<div class="profiles__create-row">' +
            '<input class="profiles__input" id="rf-profile-name" data-role="profile-name" type="text" maxlength="32" autocomplete="off" placeholder="Например: Отдел аналитики">' +
            '<button class="btn btn--primary" data-action="create-profile">Создать профиль</button>' +
          '</div>' +
          '<p class="profiles__hint">Новый профиль начинается с нуля. Старая смена сохраняется в профиле по умолчанию и не теряется при переключении.</p>' +
        '</div>' +
      '</section>';
  }

  // ---------- «Справочник терминов» (v0.7) ----------
  function renderGlossary() {
    var items = GLOSSARY.map(function (g) {
      return '<article class="glossary__item" data-glossary="' + esc(g.id) + '">' +
        '<div class="glossary__head"><h3>' + esc(g.term) + '</h3><span class="glossary__tag">' + esc(g.group) + '</span></div>' +
        '<p>' + esc(g.text) + '</p>' +
        (g.caseRef ? '<div class="glossary__ref">' + esc(g.caseRef) + '</div>' : '') +
      '</article>';
    }).join("");
    return '<button class="backlink" data-action="go-hub">← В журнал дел</button>' +
      '<section class="glossary">' +
        '<div class="eyebrow">База знаний · финансовый мониторинг</div>' +
        '<h1>Справочник терминов</h1>' +
        '<p class="lead">Коротко о том, что встречается в делах и в работе банка. Ищите по названию, сокращению или описанию.</p>' +
        '<div class="glossary__toolbar">' +
          '<input class="glossary__search" type="search" data-role="glossary-search" placeholder="Поиск: EDD, бенефициар, дроппер, транзит…" aria-label="Поиск по справочнику" autocomplete="off">' +
          '<span class="glossary__stat" aria-live="polite">' + GLOSSARY.length + ' терминов</span>' +
        '</div>' +
        '<div class="glossary__grid">' + items + '</div>' +
        '<p class="glossary__empty" hidden>Ничего не найдено — попробуйте другое слово или сокращение.</p>' +
      '</section>';
  }

  // ---------- «Входящие»: внутренняя почта банка (v0.7) ----------
  function renderInbox() {
    var letters = unlockedLettersFor(save);
    var current = null;
    if (state.letterId) {
      letters.forEach(function (m) { if (m.id === state.letterId) current = m; });
    }
    if (current) {
      var body = current.body.map(function (p) { return '<p>' + esc(p) + '</p>'; }).join("");
      return '<button class="backlink" data-action="inbox-back">← Ко входящим</button>' +
        '<section class="inbox">' +
          '<article class="letter">' +
            '<div class="letter__meta">' +
              '<div class="letter__from"><strong>' + esc(current.from) + '</strong><span>' + esc(current.role) + '</span></div>' +
              '<div class="letter__date">' + esc(current.date) + '</div>' +
            '</div>' +
            '<h1 class="letter__subject">' + esc(current.subject) + '</h1>' +
            '<div class="letter__body">' + body + '</div>' +
            '<div class="letter__actions">' +
              '<button class="btn btn--ghost btn--sm" data-action="inbox-back">← Ко входящим</button>' +
              '<button class="btn btn--ghost btn--sm" data-action="go-hub">В журнал дел</button>' +
            '</div>' +
          '</article>' +
        '</section>';
    }
    var unread = unreadMailCountFor(save);
    var rows = letters.map(function (m) {
      var isUnread = !(save.mail && save.mail[m.id]);
      return '<button class="letter-row' + (isUnread ? ' is-unread' : '') + '" data-action="open-letter" data-id="' + esc(m.id) + '">' +
        '<span class="letter-row__dot" aria-hidden="true"></span>' +
        '<span class="letter-row__main">' +
          '<span class="letter-row__from">' + esc(m.from) + ' · ' + esc(m.role) + '</span>' +
          '<strong class="letter-row__subject">' + esc(m.subject) + '</strong>' +
          '<span class="letter-row__preview">' + esc(m.preview) + '</span>' +
        '</span>' +
        '<span class="letter-row__date">' + esc(String(m.date || "").split(",")[0]) + '</span>' +
      '</button>';
    }).join("");
    return '<button class="backlink" data-action="go-hub">← В журнал дел</button>' +
      '<section class="inbox">' +
        '<div class="eyebrow">Внутренняя почта · банк «Меридиан»</div>' +
        '<h1>Входящие</h1>' +
        '<p class="lead">Письма от руководства, коллег и службы внутреннего контроля. Новые появляются по мере прохождения смены.' +
          (unread > 0 ? ' <strong>Непрочитанных: ' + unread + '.</strong>' : ' Все письма прочитаны.') + '</p>' +
        '<div class="inbox__list">' + rows + '</div>' +
        '<p class="note">Почта учебная и работает офлайн: письма хранятся в игре на этом устройстве.</p>' +
      '</section>';
  }

  // ---------- «Знания»: карточки с реальными примерами, причинами и ссылками (v0.8) ----------
  function renderKnowledge() {
    var unlocked = knowledgeUnlockedFor(save);
    var focusedId = state.knowledgeId || null;
    var cardsHtml = KNOWLEDGE.map(function (k, idx) {
      var isOpen = !!(save.results && save.results[k.caseId]);
      var c = getCase(k.caseId);
      var cls = "kcard" + (isOpen ? " is-open" : " is-locked") + (focusedId === k.id ? " is-focus" : "");
      if (!isOpen) {
        return '<article class="' + cls + '" data-kcard="' + esc(k.id) + '">' +
          '<div class="kcard__head"><span class="kcard__num">Знание ' + (idx + 1) + '</span><h3>' + esc(k.title) + '</h3></div>' +
          '<p class="kcard__locked">Откроется после разбора дела «' + esc(c ? c.title : k.caseId) + '».</p>' +
        '</article>';
      }
      return '<article class="' + cls + '" data-kcard="' + esc(k.id) + '">' +
        '<div class="kcard__head"><span class="kcard__num">Знание ' + (idx + 1) + '</span><h3>' + esc(k.title) + '</h3>' +
          '<button class="btn btn--ghost btn--sm" data-action="open-brief" data-id="' + esc(k.caseId) + '">К делу →</button></div>' +
        '<div class="kcard__section"><h4>Что произошло</h4><p>' + esc(k.what) + '</p></div>' +
        '<div class="kcard__section kcard__cause"><h4>Почему это произошло</h4><p>' + esc(k.cause) + '</p></div>' +
        '<div class="kcard__section"><h4>Как распознать</h4><ul class="kcard__signs">' + k.signs.map(function (sg) { return '<li>' + esc(sg) + '</li>'; }).join("") + '</ul></div>' +
        '<div class="kcard__links"><div class="sources__label">Куда смотреть дальше · внутренний справочник и официальные сайты</div>' +
          '<div class="refs">' + knowledgeTermsHtml(k) + knowledgeLinksHtml(k) + '</div>' +
          '<p class="kcard__links-note">Внешние ссылки открываются в новой вкладке на сайтах источников — материалы не копируются в игру.</p>' +
        '</div>' +
      '</article>';
    }).join("");
    return '<button class="backlink" data-action="go-hub">← В журнал дел</button>' +
      '<section class="knowledge">' +
        '<div class="eyebrow">База знаний · разбор причин</div>' +
        '<h1>Знания</h1>' +
        '<p class="lead">Каждое разобранное дело открывает карточку знаний: что произошло, почему это произошло с точки зрения экономики, как распознать схему и куда смотреть дальше. Открыто ' + unlocked.length + ' из ' + KNOWLEDGE.length + '.</p>' +
        '<p class="knowledge__hint">Внешние ссылки ведут на официальные сайты и открываются в новой вкладке — материалы не копируются в игру.</p>' +
        '<div class="kcard-list">' + cardsHtml + '</div>' +
      '</section>';
  }

  function renderScreen() {
    switch (state.screen) {
      case "hub": return renderHub();
      case "help": return renderHelp();
      case "career": return renderCareer();
      case "transfer": return renderTransfer();
      case "glossary": return renderGlossary();
      case "inbox": return renderInbox();
      case "profiles": return renderProfiles();
      case "knowledge": return renderKnowledge();
      case "brief": return renderBrief();
      case "case": return renderCase();
      case "decision": return renderDecision();
      case "debrief": return renderDebrief();
      default: return renderHub();
    }
  }

  function focusSelectorFor(el) {
    if (!el || !el.getAttribute) return null;
    var action = el.getAttribute("data-action");
    if (!action) return null;
    var tag = el.tagName ? el.tagName.toLowerCase() : "";
    var sel = tag + '[data-action="' + action.replace(/"/g, '\\"') + '"]';
    var id = el.getAttribute("data-id");
    if (id) sel += '[data-id="' + id.replace(/"/g, '\\"') + '"]';
    var tab = el.getAttribute("data-tab");
    if (tab) sel += '[data-tab="' + tab.replace(/"/g, '\\"') + '"]';
    return sel;
  }

  function render(opts) {
    opts = opts || {};
    var enter = state._lastScreen !== state.screen || state._lastCase !== state.caseId || !!opts.forceEnter;
    state._lastScreen = state.screen;
    state._lastCase = state.caseId;

    // Запоминаем, на чём был фокус: после перерисовки вернём его на тот же элемент (доступность с клавиатуры).
    var active = document.activeElement;
    var focusSel = active && app.contains(active) ? focusSelectorFor(active) : null;

    if (state.screen === "title") {
      app.innerHTML = renderTitle() + exitModalHtml();
    } else {
      app.innerHTML = topbar() + '<main class="wrap screen screen--' + state.screen + (enter ? ' is-enter' : '') + '">' +
        renderScreen() + '</main>' + footer() + exitModalHtml();
    }
    if (enter) {
      try { window.scrollTo(0, 0); } catch (e) { /* no-op */ }
    }
    // «Знания»: при переходе к конкретной карточке прокручиваем к ней.
    if (state.screen === "knowledge" && state.knowledgeId) {
      try {
        var kEl = app.querySelector('.kcard[data-kcard="' + state.knowledgeId + '"]');
        if (kEl && typeof kEl.scrollIntoView === "function") kEl.scrollIntoView({ block: "start" });
      } catch (e) { /* no-op */ }
    }
    if (focusSel) {
      try {
        var nextEl = app.querySelector(focusSel);
        if (nextEl && typeof nextEl.focus === "function") nextEl.focus({ preventScroll: true });
      } catch (e) { /* no-op */ }
    }
    // Диалог «Досье улик»: переводим фокус на кнопку закрытия, пока он открыт.
    if (state.sheetOpen && state.screen === "case") {
      var closeBtn = app.querySelector('.sheet [data-action="close-sheet"]');
      if (closeBtn && typeof closeBtn.focus === "function") closeBtn.focus({ preventScroll: true });
    }
    // Диалог выхода: фокус на безопасной кнопке «Остаться» (или «Вернуться в игру»).
    if (state.exitOpen) {
      var stayBtn = app.querySelector('.exit-overlay [data-action="exit-cancel"]');
      if (stayBtn && typeof stayBtn.focus === "function") stayBtn.focus({ preventScroll: true });
    } else if (state.exitClosed) {
      var returnBtn = app.querySelector('.exit-overlay [data-action="exit-return"]');
      if (returnBtn && typeof returnBtn.focus === "function") returnBtn.focus({ preventScroll: true });
    }
  }

  // ---------- события ----------
  app.addEventListener("click", function (ev) {
    var target = ev.target.closest("[data-action]");
    if (!target || !app.contains(target)) return;
    var action = target.getAttribute("data-action");
    var id = target.getAttribute("data-id");

    switch (action) {
      case "go-hub":
        goHub();
        break;
      case "go-profiles":
        if (state.screen !== "profiles") {
          state.screen = "profiles";
          state.caseId = null;
          state.lastResult = null;
          state.sheetOpen = false;
          state.letterId = null;
          state.knowledgeId = null;
          render({ forceEnter: true });
        }
        break;
      case "switch-profile":
        switchProfile(id);
        break;
      case "create-profile": {
        var nameInput = document.getElementById("rf-profile-name");
        createProfile(nameInput ? nameInput.value : "");
        break;
      }
      case "reset-case":
        resetCase();
        break;
      case "go-help":
        if (state.screen !== "help") {
          state.helpBack = state.screen === "title" ? "title" : (state.screen === "hub" ? "hub" : state.screen);
          state.screen = "help";
          render();
        }
        break;
      case "help-back":
        state.screen = state.helpBack || "title";
        render();
        break;
      case "toggle-demo":
        state.demo = !state.demo;
        if (state.demo && state.screen === "title") state.screen = "hub";
        render({ forceEnter: true });
        break;
      case "open-brief":
        openBrief(id);
        break;
      case "open-debrief":
        openDebrief(id);
        break;
      case "start-case":
        enterCase(id, true);
        break;
      case "restart-case":
        enterCase(id || state.caseId, false);
        break;
      case "retry-case":
        if (state.caseId) enterCase(state.caseId, false);
        break;
      case "go-title":
        state.screen = "title";
        state.caseId = null;
        render();
        break;
      case "exit-game":
        openExitDialog();
        break;
      case "exit-cancel":
        if (state.exitOpen) cancelExit();
        break;
      case "exit-confirm":
        if (state.exitOpen || state.exitClosed) confirmExit();
        break;
      case "exit-return":
        state.exitClosed = false;
        state.exitOpen = false;
        render();
        break;
      case "set-tab":
        setTab(target.getAttribute("data-tab") || "client");
        (function () {
          var el = document.getElementById("case-main");
          if (el) { try { el.scrollIntoView({ behavior: "smooth", block: "start" }); } catch (e) { el.scrollIntoView(); } }
        })();
        break;
      case "toggle-flag":
        if (id) toggleFlag(id);
        break;
      case "open-sheet":
        state.sheetOpen = true;
        render();
        break;
      case "close-sheet":
        if (state.sheetOpen) {
          state.sheetOpen = false;
          render();
          var opener = app.querySelector('[data-action="open-sheet"]');
          if (opener && typeof opener.focus === "function") opener.focus({ preventScroll: true });
        }
        break;
      case "set-difficulty": {
        var diffKey = target.getAttribute("data-diff");
        if (DIFFICULTY[diffKey]) {
          save.settings = save.settings || { sound: true };
          save.settings.difficulty = diffKey;
          persist();
          sfx("tick");
          showToast("Сложность: «" + DIFFICULTY[diffKey].label + "» — " + DIFFICULTY[diffKey].note);
          render();
        }
        break;
      }
      case "go-knowledge":
        if (state.screen !== "knowledge") {
          state.screen = "knowledge";
          state.caseId = null;
          state.lastResult = null;
          state.sheetOpen = false;
          state.letterId = null;
          state.knowledgeId = null;
          render({ forceEnter: true });
        }
        break;
      case "open-knowledge": {
        var foundK = null;
        KNOWLEDGE.forEach(function (k) { if (k.id === id) foundK = k; });
        if (foundK) {
          state.screen = "knowledge";
          state.knowledgeId = foundK.id;
          state.caseId = null;
          state.lastResult = null;
          state.sheetOpen = false;
          state.letterId = null;
          sfx("tick");
          render({ forceEnter: true });
        }
        break;
      }
      case "open-glossary-term": {
        var gTerm = glossaryById(id);
        if (gTerm) {
          state.screen = "glossary";
          state.caseId = null;
          state.lastResult = null;
          state.sheetOpen = false;
          state.letterId = null;
          state.knowledgeId = null;
          render({ forceEnter: true });
          try {
            var gEl = app.querySelector('.glossary__item[data-glossary="' + id + '"]');
            if (gEl) {
              gEl.classList.add("is-focus");
              if (typeof gEl.scrollIntoView === "function") gEl.scrollIntoView({ block: "center" });
            }
          } catch (e) { /* no-op */ }
        }
        break;
      }
      case "go-glossary":
        if (state.screen !== "glossary") {
          state.screen = "glossary";
          state.caseId = null;
          state.lastResult = null;
          state.sheetOpen = false;
          state.letterId = null;
          render({ forceEnter: true });
        }
        break;
      case "go-inbox":
        if (state.screen !== "inbox") {
          state.screen = "inbox";
          state.caseId = null;
          state.lastResult = null;
          state.sheetOpen = false;
          state.letterId = null;
          render({ forceEnter: true });
        }
        break;
      case "open-letter": {
        var inboxLetters = unlockedLettersFor(save);
        var foundLetter = null;
        inboxLetters.forEach(function (m) { if (m.id === id) foundLetter = m; });
        if (foundLetter) {
          state.screen = "inbox";
          state.letterId = foundLetter.id;
          save.mail = save.mail || {};
          if (!save.mail[foundLetter.id]) {
            save.mail[foundLetter.id] = new Date().toISOString();
            persist();
          }
          sfx("tick");
          render({ forceEnter: true });
        }
        break;
      }
      case "inbox-back":
        state.letterId = null;
        render();
        break;
      case "go-career":
        if (state.screen !== "career") {
          state.screen = "career";
          state.caseId = null;
          state.lastResult = null;
          state.sheetOpen = false;
          render({ forceEnter: true });
        }
        break;
      case "go-transfer":
        if (state.screen !== "transfer") {
          state.screen = "transfer";
          state.caseId = null;
          state.lastResult = null;
          state.sheetOpen = false;
          render({ forceEnter: true });
        }
        break;
      case "bind-account":
        bindAccountFromInput();
        break;
      case "unbind-account":
        unbindAccount();
        break;
      case "select-transfer-code": {
        var codeEl0 = document.getElementById("rf-transfer-code");
        if (codeEl0) {
          if (typeof codeEl0.focus === "function") codeEl0.focus();
          if (typeof codeEl0.select === "function") codeEl0.select();
          showToast("Код выделен — скопируйте его и вставьте на телефоне");
        }
        break;
      }
      case "copy-transfer-code": {
        var codeEl = document.getElementById("rf-transfer-code");
        var codeTxt = codeEl ? codeEl.value : encodeTransfer(save);
        if (copyTextSync(codeTxt)) {
          showToast("Код переноса скопирован — отправьте его себе и вставьте на телефоне");
        } else {
          showToast("Копируем код…");
          copyTextAsync(codeTxt, function (ok) {
            if (ok) {
              showToast("Код переноса скопирован — отправьте его себе и вставьте на телефоне");
            } else {
              if (codeEl) {
                if (typeof codeEl.focus === "function") codeEl.focus();
                if (typeof codeEl.select === "function") codeEl.select();
              }
              showToast("Не удалось скопировать автоматически — код выделен, скопируйте его вручную");
            }
          });
        }
        break;
      }
      case "load-transfer-code": {
        var inputEl = document.getElementById("rf-transfer-input");
        importTransferCode(inputEl ? inputEl.value : "");
        break;
      }
      case "export-progress":
        exportProgress();
        break;
      case "go-decision":
        if (state.caseId) {
          saveDraft();
          state.sheetOpen = false;
          state.screen = "decision";
          render({ forceEnter: true });
        }
        break;
      case "go-case":
        if (state.caseId) {
          saveDraft();
          state.sheetOpen = false;
          state.screen = "case";
          render({ forceEnter: true });
        }
        break;
      case "select-decision":
        if (id) selectDecision(id);
        break;
      case "submit-decision":
        submitDecision();
        break;
      case "share-result": {
        var sc = getCase(state.caseId);
        var sr = state.lastResult;
        if (sc && sr) {
          var shareTxt = shareTextFor(sc, sr);
          if (copyTextSync(shareTxt)) {
            showToast("Результат скопирован — вставьте его в чат или соцсеть");
          } else {
            showToast("Копируем результат…");
            copyTextAsync(shareTxt, function (ok) {
              if (ok) showToast("Результат скопирован — вставьте его в чат или соцсеть");
              else showToast("Не удалось скопировать автоматически. Выделите текст и скопируйте вручную: " + shareTxt);
            });
          }
        }
        break;
      }
      case "toggle-sound":
        save.settings.sound = !(save.settings && save.settings.sound !== false);
        persist();
        render();
        if (save.settings.sound) sfx("flag");
        break;
      case "reset-progress":
        if (window.confirm("Сбросить весь прогресс по делам? Это действие нельзя отменить.")) {
          var keepProfile = save.profile ? { name: save.profile.name || "", id: save.profile.id || "", createdAt: save.profile.createdAt || "" } : null;
          save = defaultSave();
          if (keepProfile && (keepProfile.name || keepProfile.id)) save.profile = keepProfile;
          persist();
          state.demo = false;
          state.caseId = null;
          state.sheetOpen = false;
          state.screen = "title";
          render({ forceEnter: true });
        }
        break;
      case "mock-flag": {
        // Интерактивная демо-карточка на титульном экране: отметка фактов без влияния на прогресс.
        if (target && target.classList) {
          var mockOn = target.classList.toggle("is-on");
          target.setAttribute("aria-pressed", mockOn ? "true" : "false");
          var mock = target.closest ? target.closest(".mock") : null;
          if (mock) {
            var mockRows = mock.querySelectorAll(".mock__row.is-on");
            var mockCount = mock.querySelector(".mock__count");
            if (mockCount) mockCount.textContent = "Отмечено: " + mockRows.length + " из 3";
            mock.classList.toggle("is-hot", mockRows.length > 0);
          }
          sfx(mockOn ? "flag" : "unflag");
        }
        break;
      }
      case "filter-review": {
        // Фильтр улик в разборе: показывает только выбранный статус, без перерисовки.
        var filterKey = target.getAttribute("data-filter") || "all";
        var reviewItems = app.querySelectorAll(".review-item");
        for (var ri = 0; ri < reviewItems.length; ri++) {
          var show = filterKey === "all" || reviewItems[ri].getAttribute("data-review-status") === filterKey;
          reviewItems[ri].classList.toggle("is-hidden", !show);
        }
        var filterBtns = app.querySelectorAll('[data-action="filter-review"]');
        for (var bi = 0; bi < filterBtns.length; bi++) {
          var activeBtn = filterBtns[bi] === target;
          filterBtns[bi].classList.toggle("is-active", activeBtn);
          filterBtns[bi].setAttribute("aria-pressed", activeBtn ? "true" : "false");
        }
        sfx("tick");
        break;
      }
      default:
        break;
    }
  });

  // Импорт прогресса: файл выбирается скрытым input внутри кнопки-ярлыка «Загрузить прогресс».
  app.addEventListener("change", function (ev) {
    var t = ev.target;
    if (!t || !t.getAttribute || t.getAttribute("data-action") !== "import-progress-file") return;
    var file = t.files && t.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () { importProgressText(String(reader.result)); };
    reader.onerror = function () { showToast("Не удалось прочитать файл прогресса"); };
    reader.readAsText(file);
  });

  // Поиск по справочнику и автосохранение заметок по делу (v0.7). Без перерисовки, чтобы не терять фокус и курсор.
  app.addEventListener("input", function (ev) {
    var t = ev.target;
    if (!t || !t.getAttribute) return;
    var role = t.getAttribute("data-role");
    if (role === "glossary-search") {
      var qv = String(t.value || "").trim().toLowerCase();
      var items = app.querySelectorAll(".glossary__item");
      var shown = 0;
      for (var gi = 0; gi < items.length; gi++) {
        var hay = (items[gi].textContent || "").toLowerCase();
        var show = !qv || hay.indexOf(qv) !== -1;
        items[gi].hidden = !show;
        if (show) shown++;
      }
      var emptyEl = app.querySelector(".glossary__empty");
      if (emptyEl) emptyEl.hidden = shown !== 0;
      var statEl = app.querySelector(".glossary__stat");
      if (statEl) statEl.textContent = qv ? ("Найдено: " + shown) : (GLOSSARY.length + " терминов");
    } else if (role === "case-note") {
      var cid = t.getAttribute("data-case");
      if (cid && getCase(cid)) {
        save.notes = save.notes || {};
        var val = String(t.value || "").slice(0, 4000);
        if (val.trim()) save.notes[cid] = val;
        else delete save.notes[cid];
        persist();
      }
    }
  });

  // Ввод имени сотрудника и нового профиля с клавиатуры: Enter подтверждает (v0.6, v0.9).
  app.addEventListener("keydown", function (ev) {
    if (ev.key !== "Enter") return;
    var t = ev.target;
    if (!t || !t.getAttribute) return;
    var role = t.getAttribute("data-role");
    if (role === "account-name") {
      ev.preventDefault();
      bindAccountFromInput();
    } else if (role === "profile-name") {
      ev.preventDefault();
      createProfile(t.value);
    }
  });

  // ---------- клавиатура ----------
  document.addEventListener("keydown", function (ev) {
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    var tag = ev.target && ev.target.tagName ? ev.target.tagName : "";
    if (tag === "INPUT" || tag === "TEXTAREA" || (ev.target && ev.target.isContentEditable)) return;
    var key = ev.key;
    if (key === "Escape") {
      if (state.exitOpen) {
        state.exitOpen = false;
        render();
        return;
      }
      if (state.exitClosed) {
        state.exitClosed = false;
        render();
        return;
      }
      if (state.screen === "case" && state.sheetOpen) {
        state.sheetOpen = false;
        render();
      } else if (state.screen === "decision" && state.caseId) {
        saveDraft();
        state.screen = "case";
        render({ forceEnter: true });
      } else if (state.screen === "help") {
        state.screen = state.helpBack || "title";
        render();
      } else if (state.screen === "profiles") {
        state.screen = "hub";
        render();
      } else if (state.screen === "glossary" || state.screen === "inbox" || state.screen === "knowledge") {
        if (state.letterId) {
          state.letterId = null;
          render();
        } else if (state.screen === "knowledge" && state.knowledgeId) {
          state.knowledgeId = null;
          render();
        } else {
          state.screen = "hub";
          state.knowledgeId = null;
          render();
        }
      }
      return;
    }
    if (state.screen === "case" && (key === "ArrowRight" || key === "ArrowLeft" || key === "Home" || key === "End")) {
      ev.preventDefault();
      var curIdx = 0;
      for (var ti = 0; ti < TAB_DEFS.length; ti++) if (TAB_DEFS[ti].key === state.tab) curIdx = ti;
      var nextIdx = curIdx;
      if (key === "ArrowRight") nextIdx = (curIdx + 1) % TAB_DEFS.length;
      else if (key === "ArrowLeft") nextIdx = (curIdx - 1 + TAB_DEFS.length) % TAB_DEFS.length;
      else if (key === "Home") nextIdx = 0;
      else if (key === "End") nextIdx = TAB_DEFS.length - 1;
      setTab(TAB_DEFS[nextIdx].key);
      return;
    }
    if (state.screen === "case" && key >= "1" && key <= "4") {
      var t = TAB_DEFS[parseInt(key, 10) - 1];
      if (t) setTab(t.key);
      return;
    }
    if (state.screen === "decision") {
      var c = getCase(state.caseId);
      if (!c) return;
      if (key === "ArrowDown" || key === "ArrowUp") {
        ev.preventDefault();
        var opts = c.decision.options;
        var ci = -1;
        for (var oi = 0; oi < opts.length; oi++) if (opts[oi].id === state.decisionId) ci = oi;
        var ni = ci === -1 ? (key === "ArrowDown" ? 0 : opts.length - 1) : (ci + (key === "ArrowDown" ? 1 : -1) + opts.length) % opts.length;
        selectDecision(opts[ni].id);
      } else if (key >= "1" && key <= "4") {
        var opt = c.decision.options[parseInt(key, 10) - 1];
        if (opt) selectDecision(opt.id);
      } else if (key === "Enter" && state.decisionId) {
        ev.preventDefault();
        submitDecision();
      }
    }
  });

  render({ forceEnter: true });
})();


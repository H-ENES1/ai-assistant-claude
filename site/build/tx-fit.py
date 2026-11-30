# 30.11.2026: asıl işi (limit tahmini, sığmazsa uyarı, sohbet/saat hesabı) öne alan site metinleri, 10 dil.
# Bir kez çalıştırılıp index.src.html'e (TR, EN) ve l10n/*.json'a (diğerleri) yazıldı; yeniden çalıştırmak güvenli (anahtarı günceller).
import json, re, sys, pathlib
B = pathlib.Path(__file__).parent

TX = {
 "lede": {
  "tr": "Token Tahmini, yazdığın mesajın Claude limitinden ne kadar yiyeceğini gönder tuşuna basmadan söyler. Sığmayacaksa önceden uyarır, iş yarıda kalmaz. Sohbet geçmişini, ekleri, önbelleği ve yoğun saatleri hesaba katar; zamanla senin planını öğrenir.",
  "en": "Token Forecast tells you how much of your Claude limit a message will use before you hit send. If it won't fit, it warns you first, so no work gets cut off halfway. It accounts for chat history, attachments, cache and peak hours, and learns your plan over time.",
  "de": "Token Forecast zeigt dir, wie viel deines Claude-Limits eine Nachricht verbraucht, bevor du sie sendest. Passt sie nicht mehr hinein, warnt es dich vorher, damit keine Arbeit mittendrin abbricht. Chatverlauf, Anhänge, Cache und Stoßzeiten werden berücksichtigt; mit der Zeit lernt es deinen Plan.",
  "fr": "Token Forecast t'indique quelle part de ta limite Claude un message va consommer, avant même que tu l'envoies. S'il ne rentre pas, il te prévient d'abord : aucun travail coupé en plein milieu. Il tient compte de l'historique, des pièces jointes, du cache et des heures de pointe, et apprend ton forfait avec le temps.",
  "es": "Token Forecast te dice cuánto de tu límite de Claude usará un mensaje antes de enviarlo. Si no cabe, te avisa antes, para que ningún trabajo quede a medias. Tiene en cuenta el historial del chat, los adjuntos, la caché y las horas punta, y aprende tu plan con el tiempo.",
  "it": "Token Forecast ti dice quanto del tuo limite Claude userà un messaggio prima che tu lo invii. Se non ci sta, ti avvisa prima, così nessun lavoro si interrompe a metà. Tiene conto di cronologia, allegati, cache e ore di punta, e col tempo impara il tuo piano.",
  "pt": "O Token Forecast mostra quanto do seu limite do Claude uma mensagem vai usar antes de você enviar. Se não couber, ele avisa antes, para nenhum trabalho parar no meio. Considera o histórico da conversa, anexos, cache e horários de pico, e aprende o seu plano com o tempo.",
  "ru": "Token Forecast показывает, какую часть лимита Claude съест сообщение, ещё до отправки. Если оно не поместится, предупредит заранее, и работа не оборвётся на середине. Учитывает историю чата, вложения, кэш и часы пик и со временем узнаёт ваш тариф.",
  "ja": "Token Forecast は、送信する前にそのメッセージが Claude の上限をどれだけ使うかを教えます。収まらないときは先に警告するので、作業が途中で止まりません。会話履歴・添付・キャッシュ・ピーク時間を考慮し、使うほどあなたのプランを学習します。",
  "zh": "Token Forecast 会在你点发送之前告诉你,这条消息会用掉多少 Claude 限额。放不下时提前提醒,工作不会中途被打断。它会把聊天记录、附件、缓存和高峰时段算进去,并随着使用逐渐了解你的套餐。",
 },
 "syFk": {"tr": "3 · SIĞAR MI?", "en": "3 · WILL IT FIT?", "de": "3 · PASST ES?", "fr": "3 · ÇA RENTRE ?", "es": "3 · ¿CABE?", "it": "3 · CI STA?", "pt": "3 · CABE?", "ru": "3 · ПОМЕСТИТСЯ?", "ja": "3 · 収まる?", "zh": "3 · 放得下吗?"},
 "syFh": {"tr": "Limit bitmeden haber verir.", "en": "It warns you before the limit runs out.", "de": "Es warnt, bevor das Limit aufgebraucht ist.", "fr": "Il prévient avant que la limite ne s'épuise.", "es": "Te avisa antes de que se acabe el límite.", "it": "Ti avvisa prima che il limite finisca.", "pt": "Avisa antes de o limite acabar.", "ru": "Предупреждает до того, как лимит закончится.", "ja": "上限に達する前に知らせます。", "zh": "在限额用完之前提醒你。"},
 "syFp": {
  "tr": "Mesaj kalan limitine sığmayacaksa göndermeden söyler ve limitin ne zaman yenileneceğini yazar. İş yarıda kalmaz: yenilenmeyi bekle, işi böl ya da yeni sohbete geç.",
  "en": "If the message won't fit in what you have left, it says so before you send and shows when the limit resets. Nothing gets cut off halfway: wait for the reset, split the job or start a new chat.",
  "de": "Passt die Nachricht nicht mehr ins Restlimit, sagt es das vor dem Senden und zeigt, wann das Limit zurückgesetzt wird. Nichts bricht mittendrin ab: warte auf den Reset, teile die Aufgabe oder starte einen neuen Chat.",
  "fr": "Si le message ne rentre pas dans ce qu'il te reste, il le dit avant l'envoi et indique quand la limite se réinitialise. Rien n'est coupé en plein milieu : attends la réinitialisation, découpe la tâche ou ouvre un nouveau chat.",
  "es": "Si el mensaje no cabe en lo que te queda, lo dice antes de enviarlo y muestra cuándo se reinicia el límite. Nada queda a medias: espera al reinicio, divide la tarea o abre un chat nuevo.",
  "it": "Se il messaggio non ci sta in ciò che ti resta, te lo dice prima dell'invio e mostra quando il limite si azzera. Niente si interrompe a metà: aspetta il reset, dividi il lavoro o apri una nuova chat.",
  "pt": "Se a mensagem não couber no que resta, ele avisa antes do envio e mostra quando o limite reinicia. Nada para no meio: espere o reinício, divida a tarefa ou abra uma nova conversa.",
  "ru": "Если сообщение не поместится в остаток, оно скажет об этом до отправки и покажет, когда лимит обновится. Ничего не обрывается на середине: дождитесь сброса, разбейте задачу или начните новый чат.",
  "ja": "残りの上限に収まらないときは送信前に知らせ、上限がいつリセットされるかも表示します。途中で止まることはありません。リセットを待つ、作業を分ける、新しいチャットを始める、から選べます。",
  "zh": "如果消息放不进剩余限额,它会在发送前告诉你,并显示限额何时重置。工作不会中途中断:等重置、把任务拆开,或开一个新对话。",
 },
 "fitL": {"tr": "5 saatlik oturum", "en": "5-hour session", "de": "5-Stunden-Sitzung", "fr": "Session de 5 h", "es": "Sesión de 5 horas", "it": "Sessione di 5 ore", "pt": "Sessão de 5 horas", "ru": "5-часовая сессия", "ja": "5時間セッション", "zh": "5 小时会话"},
 "fitU": {"tr": "kullanılan %91 · bu mesaj ≈ %13", "en": "used 91% · this message ≈ 13%", "de": "verbraucht 91 % · diese Nachricht ≈ 13 %", "fr": "utilisé 91 % · ce message ≈ 13 %", "es": "usado 91 % · este mensaje ≈ 13 %", "it": "usato 91% · questo messaggio ≈ 13%", "pt": "usado 91% · esta mensagem ≈ 13%", "ru": "использовано 91 % · это сообщение ≈ 13 %", "ja": "使用済み 91% · このメッセージ ≈ 13%", "zh": "已用 91% · 这条消息 ≈ 13%"},
 "fitW": {
  "tr": "Bu mesaj büyük ihtimalle 5 saatlik oturum limitine sığmaz (kalan %9). 1 sa 20 dk sonra yenilenir.",
  "en": "This will likely not fit in your 5-hour session (9% left). Resets in 1 h 20 min.",
  "de": "Das passt wahrscheinlich nicht mehr in deine 5-Stunden-Sitzung (9 % übrig). Reset in 1 Std. 20 Min.",
  "fr": "Ce message ne rentrera probablement pas dans ta session de 5 h (9 % restants). Réinitialisation dans 1 h 20.",
  "es": "Es probable que no quepa en tu sesión de 5 horas (queda un 9 %). Se reinicia en 1 h 20 min.",
  "it": "Probabilmente non ci sta nella tua sessione di 5 ore (resta il 9%). Si azzera tra 1 h 20 min.",
  "pt": "Provavelmente não cabe na sua sessão de 5 horas (restam 9%). Reinicia em 1 h 20 min.",
  "ru": "Скорее всего, не поместится в 5-часовую сессию (осталось 9 %). Сброс через 1 ч 20 мин.",
  "ja": "5時間セッションにはおそらく収まりません(残り 9%)。1時間20分後にリセットされます。",
  "zh": "这条消息很可能放不进 5 小时会话(剩余 9%)。1 小时 20 分钟后重置。",
 },
 "fitO1": {"tr": "Yenilenmeyi bekle", "en": "Wait for the reset", "de": "Auf Reset warten", "fr": "Attendre la réinitialisation", "es": "Esperar al reinicio", "it": "Aspetta il reset", "pt": "Esperar o reinício", "ru": "Дождаться сброса", "ja": "リセットを待つ", "zh": "等待重置"},
 "fitO2": {"tr": "İşi böl", "en": "Split the job", "de": "Aufgabe teilen", "fr": "Découper la tâche", "es": "Dividir la tarea", "it": "Dividi il lavoro", "pt": "Dividir a tarefa", "ru": "Разбить задачу", "ja": "作業を分ける", "zh": "拆分任务"},
 "fitO3": {"tr": "Yeni sohbete geç", "en": "Start a new chat", "de": "Neuer Chat", "fr": "Nouveau chat", "es": "Chat nuevo", "it": "Nuova chat", "pt": "Nova conversa", "ru": "Новый чат", "ja": "新しいチャット", "zh": "开新对话"},
 "fAh": {"tr": "Sığmayacaksa önceden söyler", "en": "Warns you if it won't fit", "de": "Warnt, wenn es nicht passt", "fr": "Prévient si ça ne rentre pas", "es": "Avisa si no cabe", "it": "Avvisa se non ci sta", "pt": "Avisa se não couber", "ru": "Предупреждает, если не поместится", "ja": "収まらないなら先に警告", "zh": "放不下就提前提醒"},
 "fAp": {
  "tr": "Mesaj 5 saatlik ya da haftalık limitine sığmayacaksa göndermeden uyarır, hangi limitin önce dolacağını ve ne zaman yenileneceğini gösterir. Uzun bir iş yarıda kalmaz.",
  "en": "If a message won't fit in your 5-hour or weekly limit, it warns you before you send, showing which limit runs out first and when it resets. Long jobs don't get cut off halfway.",
  "de": "Passt eine Nachricht nicht mehr ins 5-Stunden- oder Wochenlimit, warnt es vor dem Senden und zeigt, welches Limit zuerst voll ist und wann es zurückgesetzt wird. Lange Aufgaben brechen nicht mittendrin ab.",
  "fr": "Si un message ne rentre pas dans ta limite de 5 h ou hebdomadaire, il te prévient avant l'envoi et montre quelle limite s'épuise en premier et quand elle se réinitialise. Les longues tâches ne sont pas coupées.",
  "es": "Si un mensaje no cabe en tu límite de 5 horas o semanal, avisa antes de enviarlo y muestra qué límite se agota primero y cuándo se reinicia. Los trabajos largos no quedan a medias.",
  "it": "Se un messaggio non ci sta nel limite di 5 ore o settimanale, ti avvisa prima dell'invio e mostra quale limite finisce per primo e quando si azzera. I lavori lunghi non si interrompono a metà.",
  "pt": "Se uma mensagem não couber no limite de 5 horas ou semanal, avisa antes do envio e mostra qual limite acaba primeiro e quando reinicia. Trabalhos longos não param no meio.",
  "ru": "Если сообщение не поместится в 5-часовой или недельный лимит, предупреждает до отправки и показывает, какой лимит закончится первым и когда он обновится. Длинная работа не обрывается.",
  "ja": "メッセージが5時間または週の上限に収まらないとき、送信前に警告し、どちらの上限が先に尽きるか、いつリセットされるかを表示します。長い作業が途中で止まりません。",
  "zh": "如果消息放不进 5 小时或每周限额,会在发送前提醒你,并显示哪个限额先用完、何时重置。长任务不会中途被打断。",
 },
 "fBh": {"tr": "Kalan limitinle ne yapabilirsin", "en": "What fits in what's left", "de": "Was noch ins Restlimit passt", "fr": "Ce qui rentre dans le reste", "es": "Qué cabe en lo que te queda", "it": "Cosa ci sta in ciò che resta", "pt": "O que cabe no que resta", "ru": "Что поместится в остаток", "ja": "残りで何ができるか", "zh": "剩余限额还能做什么"},
 "fBp": {
  "tr": "Kalan limitine kaç kısa soru, açıklama, kod düzeltmesi ya da belge özeti sığacağını söyler; işini ona göre planlarsın.",
  "en": "It tells you how many short questions, explanations, code fixes or document summaries still fit in your remaining limit, so you can plan around it.",
  "de": "Es sagt dir, wie viele kurze Fragen, Erklärungen, Code-Korrekturen oder Dokumentzusammenfassungen noch ins Restlimit passen, damit du planen kannst.",
  "fr": "Il t'indique combien de questions courtes, explications, corrections de code ou résumés de documents rentrent encore dans ta limite restante, pour t'organiser.",
  "es": "Te dice cuántas preguntas cortas, explicaciones, correcciones de código o resúmenes de documentos caben aún en tu límite restante, para que planifiques.",
  "it": "Ti dice quante domande brevi, spiegazioni, correzioni di codice o riassunti di documenti ci stanno ancora nel limite rimasto, così puoi organizzarti.",
  "pt": "Diz quantas perguntas curtas, explicações, correções de código ou resumos de documentos ainda cabem no limite restante, para você se planejar.",
  "ru": "Подсказывает, сколько коротких вопросов, объяснений, исправлений кода или пересказов документов ещё поместится в остаток лимита, чтобы вы могли планировать.",
  "ja": "残りの上限に短い質問、説明、コード修正、文書要約があといくつ収まるかを教えてくれるので、計画が立てやすくなります。",
  "zh": "告诉你剩余限额还能放下多少个简短问题、解释、代码修复或文档摘要,方便你安排工作。",
 },
 "q13": {"tr": "Ücretsiz planda da çalışır mı?", "en": "Does it work on the free plan?", "de": "Funktioniert es auch im kostenlosen Plan?", "fr": "Est-ce que ça marche avec le forfait gratuit ?", "es": "¿Funciona en el plan gratuito?", "it": "Funziona anche con il piano gratuito?", "pt": "Funciona no plano gratuito?", "ru": "Работает ли на бесплатном тарифе?", "ja": "無料プランでも使えますか?", "zh": "免费套餐也能用吗?"},
 "a13": {
  "tr": "Evet. Ücretsiz, Pro, Team ve Max planlarda çalışır; plan türünü claude.ai'den okur. Ücretsiz planda limit küçük olduğu için uyarı en çok orada işe yarar. Kullanım bilgisi claude.ai'de ilk mesajını gönderdikten sonra görünür.",
  "en": "Yes. It works on Free, Pro, Team and Max; it reads your plan type from claude.ai. Limits are smallest on the free plan, so the warning helps most there. Usage shows up after you send your first message on claude.ai.",
  "de": "Ja. Es funktioniert mit Free, Pro, Team und Max und liest deinen Plan von claude.ai. Im kostenlosen Plan ist das Limit am kleinsten, dort hilft die Warnung am meisten. Die Nutzung erscheint, nachdem du auf claude.ai deine erste Nachricht gesendet hast.",
  "fr": "Oui. Il fonctionne avec Free, Pro, Team et Max ; il lit ton forfait sur claude.ai. Les limites sont les plus petites en gratuit, c'est donc là que l'alerte sert le plus. L'utilisation apparaît après ton premier message sur claude.ai.",
  "es": "Sí. Funciona en Free, Pro, Team y Max; lee tu tipo de plan desde claude.ai. En el plan gratuito el límite es el más pequeño, así que el aviso ayuda más ahí. El uso aparece después de enviar tu primer mensaje en claude.ai.",
  "it": "Sì. Funziona con Free, Pro, Team e Max; legge il tipo di piano da claude.ai. Nel piano gratuito il limite è il più piccolo, quindi l'avviso aiuta di più lì. L'utilizzo compare dopo il primo messaggio su claude.ai.",
  "pt": "Sim. Funciona nos planos Free, Pro, Team e Max; lê o tipo de plano no claude.ai. No plano gratuito o limite é o menor, então o aviso ajuda mais ali. O uso aparece depois que você envia a primeira mensagem no claude.ai.",
  "ru": "Да. Работает на Free, Pro, Team и Max; тип тарифа читается с claude.ai. На бесплатном тарифе лимит самый маленький, поэтому предупреждение там полезнее всего. Данные об использовании появляются после первого сообщения на claude.ai.",
  "ja": "はい。Free、Pro、Team、Max で動作し、プランの種類は claude.ai から読み取ります。無料プランは上限が最も小さいので、警告がいちばん役立ちます。使用状況は claude.ai で最初のメッセージを送った後に表示されます。",
  "zh": "可以。支持 Free、Pro、Team 和 Max,套餐类型从 claude.ai 读取。免费套餐的限额最小,所以提醒在那里最有用。在 claude.ai 发送第一条消息后才会显示用量。",
 },
}
LANGS = ["de", "fr", "es", "it", "pt", "ru", "ja", "zh"]
CH_SHIFT = ["sy3k", "sy4k", "sy5k", "sy6k"]  # yeni bölüm 3. sıraya girdiği için bunların numarası bir artar

def bump(v):
    return re.sub(r"^(\d+)", lambda m: str(int(m.group(1)) + 1), v)

# diğer diller
for L in LANGS:
    p = B / "l10n" / f"{L}.json"; d = json.loads(p.read_text(encoding="utf-8"))
    for k, v in TX.items(): d["d"][k] = v[L]
    if not d["d"].get("_fitShift"):
        for k in CH_SHIFT: d["d"][k] = bump(d["d"][k])
        d["d"]["_fitShift"] = "1"
    p.write_text(json.dumps(d, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
print("l10n ok")
json.dump({k: {"tr": v["tr"], "en": v["en"]} for k, v in TX.items()}, open(B / "tx-fit.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)

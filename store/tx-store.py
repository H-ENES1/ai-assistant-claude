# 30.11.2026: mağaza açıklamalarının girişi ve "önce" bölümünün ilk maddeleri asıl işi öne alacak şekilde yenilendi (10 dil),
# eklentinin kısa açıklaması (extDescription, ≤ 132 karakter) da. Yeniden çalıştırmak güvenli: işaretli satırları değiştirir.
import json, pathlib, re
R = pathlib.Path(__file__).resolve().parent.parent
D = R / "store" / "descriptions"
LOC = {"tr": "tr", "en": "en", "de": "de", "fr": "fr", "es": "es", "it": "it", "pt": "pt_BR", "ru": "ru", "ja": "ja", "zh"： "zh_CN"}

INTRO = {
 "tr": ("Mesajın limitine sığar mı? Göndermeden önce bil.",
        "Token Tahmini, claude.ai mesaj kutusunun hemen yanında, yazdığın mesajın 5 saatlik ve haftalık Claude limitinin ne kadarını yiyeceğini sen göndermeden gösterir. Sığmayacaksa önceden uyarır, böylece uzun bir iş yarıda kalmaz. Sohbet geçmişini, ekleri, önbelleği ve yoğun saatleri hesaba katar; Ücretsiz, Pro, Team ve Max planlarda çalışır ve zamanla senin planını öğrenir."),
 "en": ("Will this message fit in your limit? Know before you send.",
        "Token Forecast shows, right next to the claude.ai message box, how much of your 5-hour and weekly Claude limit a message will use, before you press send. If it won't fit, it warns you first, so long work doesn't get cut off halfway. It accounts for chat history, attachments, cache and peak hours, works on Free, Pro, Team and Max, and learns your plan over time."),
 "de": ("Passt die Nachricht noch ins Limit? Wisse es vor dem Senden.",
        "Token Forecast zeigt direkt neben dem Nachrichtenfeld von claude.ai, wie viel deines 5-Stunden- und Wochenlimits eine Nachricht verbraucht, bevor du sie sendest. Passt sie nicht mehr hinein, warnt es dich vorher, damit lange Arbeit nicht mittendrin abbricht. Chatverlauf, Anhänge, Cache und Stoßzeiten werden berücksichtigt; es funktioniert mit Free, Pro, Team und Max und lernt deinen Plan mit der Zeit."),
 "fr": ("Ce message rentre-t-il dans ta limite ? Sache-le avant d'envoyer.",
        "Token Forecast affiche, juste à côté du champ de message de claude.ai, quelle part de ta limite Claude de 5 h et hebdomadaire un message va consommer, avant l'envoi. S'il ne rentre pas, il te prévient d'abord : un long travail n'est pas coupé en plein milieu. Il tient compte de l'historique, des pièces jointes, du cache et des heures de pointe, fonctionne avec Free, Pro, Team et Max, et apprend ton forfait avec le temps."),
 "es": ("¿Cabe este mensaje en tu límite? Sábelo antes de enviarlo.",
        "Token Forecast muestra, junto al cuadro de mensaje de claude.ai, cuánto de tu límite de Claude de 5 horas y semanal usará un mensaje, antes de enviarlo. Si no cabe, te avisa primero para que un trabajo largo no quede a medias. Tiene en cuenta el historial, los adjuntos, la caché y las horas punta; funciona en Free, Pro, Team y Max y aprende tu plan con el tiempo."),
 "it": ("Questo messaggio ci sta nel tuo limite? Saperlo prima di inviare.",
        "Token Forecast mostra, accanto alla casella di messaggio di claude.ai, quanto del tuo limite Claude di 5 ore e settimanale userà un messaggio, prima dell'invio. Se non ci sta, ti avvisa prima, così un lavoro lungo non si interrompe a metà. Tiene conto di cronologia, allegati, cache e ore di punta; funziona con Free, Pro, Team e Max e col tempo impara il tuo piano."),
 "pt": ("Esta mensagem cabe no seu limite? Saiba antes de enviar.",
        "O Token Forecast mostra, ao lado da caixa de mensagem do claude.ai, quanto do seu limite do Claude de 5 horas e semanal uma mensagem vai usar, antes do envio. Se não couber, avisa antes, para um trabalho longo não parar no meio. Considera o histórico, anexos, cache e horários de pico; funciona nos planos Free, Pro, Team e Max e aprende o seu plano com o tempo."),
 "ru": ("Поместится ли сообщение в лимит? Узнайте до отправки.",
        "Token Forecast прямо рядом с полем ввода claude.ai показывает, какую часть 5-часового и недельного лимита Claude съест сообщение, ещё до отправки. Если оно не поместится, предупредит заранее, и длинная работа не оборвётся на середине. Учитывает историю чата, вложения, кэш и часы пик; работает на Free, Pro, Team и Max и со временем узнаёт ваш тариф."),
 "ja": ("このメッセージは上限に収まる?送る前にわかります。",
        "Token Forecast は claude.ai の入力欄のすぐ横に、そのメッセージが5時間と週の Claude 上限をどれだけ使うかを送信前に表示します。収まらないときは先に警告するので、長い作業が途中で止まりません。会話履歴・添付・キャッシュ・ピーク時間を考慮し、Free・Pro・Team・Max で動作し、使うほどあなたのプランを学習します。"),
 "zh"： （"这条消息放得进限额吗？发送前就知道。",
        "Token Forecast 就在 claude.ai 输入框旁边,在你发送前显示这条消息会用掉多少 5 小时和每周 Claude 限额。放不下时会提前提醒,长任务不会中途被打断。它会考虑聊天记录、附件、缓存和高峰时段,支持 Free、Pro、Team 和 Max,并随着使用逐渐了解你的套餐。"),
}
# "önce" bölümünün başına girecek iki madde
BUL = {
 "tr": ["• Sığmayacaksa önceden uyarır: hangi limitin önce dolacağını ve ne zaman yenileneceğini söyler. Bekle, işi böl ya da yeni sohbete geç; iş yarıda kalmaz.",
        "• Kalan limitinle ne yapabilirsin: kaç kısa soru, açıklama, kod düzeltmesi ya da belge özeti sığar."],
 "en": ["• Warns you if it won't fit: which limit runs out first and when it resets. Wait, split the job or start a new chat; nothing gets cut off halfway.",
        "• What fits in what's left: how many short questions, explanations, code fixes or document summaries."],
 "de": ["• Warnt, wenn es nicht passt: welches Limit zuerst voll ist und wann es zurückgesetzt wird. Warten, Aufgabe teilen oder neuer Chat; nichts bricht mittendrin ab.",
        "• Was noch ins Restlimit passt: wie viele kurze Fragen, Erklärungen, Code-Korrekturen oder Dokumentzusammenfassungen."],
 "fr": ["• Prévient si ça ne rentre pas : quelle limite s'épuise en premier et quand elle se réinitialise. Attendre, découper la tâche ou ouvrir un nouveau chat ; rien n'est coupé en plein milieu.",
        "• Ce qui rentre dans le reste : combien de questions courtes, explications, corrections de code ou résumés de documents."],
 "es": ["• Avisa si no cabe: qué límite se agota primero y cuándo se reinicia. Espera, divide la tarea o abre un chat nuevo; nada queda a medias.",
        "• Qué cabe en lo que te queda: cuántas preguntas cortas, explicaciones, correcciones de código o resúmenes de documentos."],
 "it": ["• Avvisa se non ci sta: quale limite finisce per primo e quando si azzera. Aspetta, dividi il lavoro o apri una nuova chat; niente si interrompe a metà.",
        "• Cosa ci sta in ciò che resta: quante domande brevi, spiegazioni, correzioni di codice o riassunti di documenti."],
 "pt": ["• Avisa se não couber: qual limite acaba primeiro e quando reinicia. Espere, divida a tarefa ou abra uma nova conversa; nada para no meio.",
        "• O que cabe no que resta: quantas perguntas curtas, explicações, correções de código ou resumos de documentos."],
 "ru": ["• Предупреждает, если не поместится: какой лимит закончится первым и когда обновится. Подождите, разбейте задачу или начните новый чат — ничего не оборвётся на середине.",
        "• Что поместится в остаток: сколько коротких вопросов, объяснений, исправлений кода или пересказов документов."],
 "ja": ["• 収まらないときは事前に警告:どの上限が先に尽きるか、いつリセットされるか。待つ・分ける・新しいチャットで、作業が途中で止まりません。",
        "• 残りで何ができるか:短い質問、説明、コード修正、文書要約があといくつ収まるか。"],
 "zh"： ["• 放不下就提前提醒：哪个限额先用完、何时重置。等一等、拆分任务或开新对话，工作不会中途中断。",
        "• 剩余限额还能做什么:还能放下多少简短问题、解释、代码修复或文档摘要。"],
}
SHORT = {
 "tr": "Claude'a göndermeden önce mesajın limitinden ne kadar yiyeceğini gösterir, sığmayacaksa uyarır; sohbeti ve saati hesaba katar.",
 "en": "See how much of your Claude limit a message will use before you send it, and get warned if it won't fit. Chat and time aware.",
 "de": "Zeigt vor dem Senden, wie viel deines Claude-Limits eine Nachricht verbraucht, und warnt, wenn sie nicht mehr passt.",
 "fr": "Voyez la part de votre limite Claude qu'un message utilisera avant l'envoi, et soyez prévenu s'il ne rentre pas.",
 "es": "Mira cuánto de tu límite de Claude usará un mensaje antes de enviarlo y recibe un aviso si no cabe.",
 "it": "Scopri quanto del tuo limite Claude userà un messaggio prima di inviarlo e ricevi un avviso se non ci sta.",
 "pt": "Veja quanto do seu limite do Claude uma mensagem vai usar antes de enviar e seja avisado se não couber.",
 "ru": "Показывает до отправки, какую часть лимита Claude съест сообщение, и предупреждает, если оно не поместится.",
 "ja": "送信前に、そのメッセージが Claude の上限をどれだけ使うかを表示し、収まらないときは警告します。",
 "zh"： "发送前显示这条消息会用掉多少 Claude 限额，放不下时提前提醒。",
}
for L, (head, intro) in INTRO.items():
    p = D / f"{L}.txt"; lines = p.read_text(encoding="utf-8").split("\n")
    # ilk iki paragraf: başlık satırı + giriş paragrafı
    paras = "\n".join(lines).split("\n\n")
    paras[0], paras[1] = head, intro
    txt = "\n\n".join(paras)
    if "<!--fit-->" not in txt and BUL[L][0] not in txt:
        sec = txt.split("\n\n")[2]  # "önce" bölümü: başlık satırı + maddeler
        h, rest = sec.split("\n", 1)
        txt = txt.replace(sec, h + "\n" + "\n".join(BUL[L]) + "\n" + rest, 1)
    p.write_text(txt, encoding="utf-8")
    assert len(SHORT[L]) <= 132, (L, len(SHORT[L]))
    mp = R / "extension" / "_locales" / LOC[L] / "messages.json"
    m = json.loads(mp.read_text(encoding="utf-8")); m["extDescription"]["message"] = SHORT[L]
    mp.write_text(json.dumps(m, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print("ok")

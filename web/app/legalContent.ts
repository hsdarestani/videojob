type Section = readonly [heading: string, text: string];
type LegalPage = { title: string; englishTitle: string; de: readonly Section[]; en: readonly Section[] };

export const LEGAL_VERSION = "1.0";

export const legalPages = {
  terms: {
    title: "Nutzungsbedingungen",
    englishTitle: "Terms of Service",
    de: [
      ["Geltungsbereich", "VideoJob vermittelt den Kontakt zwischen Bewerbenden und Arbeitgebern in Deutschland, Österreich und der Schweiz. Die Plattform umfasst Video-Stellenanzeigen, Bewerbungen, Nachrichten, Termine und je nach Verfügbarkeit Schichten oder Vertragsdokumente. Arbeitsverträge und Einstellungsentscheidungen liegen bei den beteiligten Parteien."],
      ["Konto und Mindestalter", "Bewerbende müssen mindestens 16 Jahre alt sein. Für 16- und 17-Jährige gelten zusätzliche Schutz- und Sichtbarkeitsbeschränkungen. Firmenkonten setzen die Volljährigkeit und die Befugnis voraus, für das Unternehmen zu handeln. Halte deine Angaben aktuell, schütze deine Zugangsdaten und melde einen vermuteten Missbrauch über den Support."],
      ["Bewerbungen und Sichtbarkeit", "Wähle die Sichtbarkeit deines Profils und prüfe vor dem Absenden, welche Angaben, Antworten und Unterlagen ein Arbeitgeber erhält. Bei einer anonymen Bewerbung bestimmst du, wann du deine Identität freigibst. Arbeitgeber dürfen erhaltene Daten nur für zulässige Recruitingzwecke und im erforderlichen Umfang nutzen."],
      ["Pflichten der Arbeitgeber", "Veröffentliche echte, aktuelle Stellen mit zutreffenden Angaben zur Tätigkeit und zum Arbeitsort. Beachte die jeweils geltenden Vorschriften zu Beschäftigung, Jugendschutz, Gleichbehandlung und Vergütung. Verwende Teamzugänge ausschließlich für befugte Personen und entscheide persönlich über Bewerbungen."],
      ["Inhalte, Rechte und Moderation", "Lade nur Inhalte hoch, für die du über die erforderlichen Rechte und Einwilligungen verfügst. Du erlaubst VideoJob, die Inhalte für die von dir gewählte Nutzung zu speichern, technisch aufzubereiten und den berechtigten Personen anzuzeigen. Bei rechtswidrigen, irreführenden, diskriminierenden oder missbräuchlichen Inhalten kann VideoJob den Zugriff beschränken und Inhalte prüfen. Meldungen und Einwände sind über die Melde- und Supportfunktionen möglich."],
      ["Empfehlungen und weitere Dienste", "Empfehlungen und optionale Assistenzfunktionen unterstützen die Suche und die Vorbereitung von Bewerbungen. Prüfe Entwürfe vor der Freigabe. Für externe Kalender-, Signatur- oder Zahlungsdienste gelten die bei ihrer Nutzung angezeigten Bedingungen. Eine Schichtanfrage wird durch eine Bestätigung verbindlich, soweit die jeweilige Buchungsregel dies vorsieht."],
      ["Entgelte, Kündigung und Verbraucherrechte", "Für etwaige kostenpflichtige Leistungen werden Preis, Laufzeit, Zahlungsweg, Verlängerung und Kündigungsbedingungen vor der Bestellung angezeigt. Informationen zu einem anwendbaren Widerrufsrecht werden vor der Bestellung bereitgestellt. Zwingende gesetzliche Verbraucherrechte bleiben unberührt."],
      ["Beendigung, Änderungen und Haftung", "Du kannst dein Konto in den Kontoeinstellungen löschen. Bei einer Firmeninhaberschaft prüft der Support die Kontolöschung und die Zuordnung der Firmenunterlagen. Änderungen der Bedingungen werden mit Versionsnummer zugänglich gemacht. Gesetzliche Ansprüche und zwingende Haftungsregeln bleiben unberührt."],
    ],
    en: [
      ["Scope", "VideoJob connects applicants and employers in Germany, Austria and Switzerland. The platform offers video vacancies, applications, messaging, interviews and, where available, shifts or contract documents. The parties make employment decisions and conclude employment contracts."],
      ["Accounts and minimum age", "Applicants must be at least 16. Additional visibility and safety controls apply to applicants aged 16 or 17. Company accounts require an adult authorized to act on behalf of the company. Keep your details current, protect your login credentials and report suspected misuse through support."],
      ["Applications and visibility", "Choose who can see your profile and review which details, answers and documents an employer will receive before applying. For an anonymous application, you choose when to disclose your identity. Employers may use the data they receive only for lawful recruitment purposes and as necessary."],
      ["Employer responsibilities", "Publish genuine, current vacancies with accurate information about the role and location. Follow the applicable employment, youth protection, equal treatment and pay rules. Restrict team access to authorized users and retain human oversight of recruitment decisions."],
      ["Content, rights and moderation", "Upload content only when you hold the necessary rights and permissions. You allow VideoJob to store and technically process your content and show it to the people entitled to see it for the purpose you chose. VideoJob may review or restrict unlawful, misleading, discriminatory or abusive content. Use the reporting and support features to report a problem or challenge a moderation decision."],
      ["Recommendations and external services", "Recommendations and optional assistance can help with discovery and preparing an application. Review drafts before approving them. External calendar, signature and payment services are governed by the terms shown when you use them. A shift request becomes binding on confirmation where the booking terms provide for it."],
      ["Charges, cancellation and consumer rights", "For paid services, the applicable price, term, payment method, renewal and cancellation terms will be shown before ordering. Information about applicable withdrawal rights will be provided before ordering. Mandatory statutory consumer rights remain in force."],
      ["Account closure, amendments and liability", "Use your settings to delete your account. For company owners, support reviews the deletion request and the handling of company records. Changes to these terms are made available with their version number. Statutory claims and mandatory liability rules remain in force."],
    ],
  },
  privacy: {
    title: "Datenschutzerklärung",
    englishTitle: "Privacy Policy",
    de: [
      ["Verantwortlicher und Kontakt", "Der Entwurf benennt A+ Solution GmbH, Carl-Sonnenschein-Straße 57, 65936 Frankfurt am Main, als Betreiberin. Firmenkontakt und rechtliche Angaben stehen im Impressum. Die Zuständigkeit als Verantwortliche für VideoJob und die Datenschutzkontaktstelle werden vor Inkrafttreten bestätigt."],
      ["Welche Daten wir verarbeiten", "Wir verarbeiten Kontaktdaten, Altersgruppe, Rolle, Sprachwahl und Anmeldedaten. Je nach Nutzung kommen Berufserfahrung, Qualifikationen, Standort- und Arbeitspräferenzen, Lebensläufe, Zeugnisse, Profilfotos und Videos, Bewerbungen, Nachrichten, Termine, Schichten, Vertragsunterlagen, Meldungen, Supportanfragen und Abrechnungsdaten hinzu. Technische Sitzungs- und Zugriffsereignisse helfen, Konten und die Plattform zu schützen."],
      ["Wofür und auf welcher Grundlage", "Konto, Bewerbungen und beauftragte Leistungen werden zur Durchführung des Vertrags oder vorvertraglicher Schritte verarbeitet (Art. 6 Abs. 1 lit. b DSGVO). Missbrauchsschutz, Systemsicherheit und Moderation erfolgen im berechtigten Interesse am sicheren Betrieb (lit. f). Gesetzlich erforderliche Nachweise dienen der Erfüllung rechtlicher Pflichten (lit. c). Für optionale Funktionen, die eine Einwilligung erfordern, holen wir diese gesondert ein (lit. a). In der Schweiz gilt das DSG, soweit es anwendbar ist."],
      ["Sichtbarkeit, Empfehlungen und Standort", "Die Profileinstellungen steuern die Sichtbarkeit. Bewerbungsunterlagen werden den für die jeweilige Stelle befugten Personen nur im freigegebenen Umfang angezeigt. Empfehlungen können Angaben aus dem Profil und freigegebene Interaktionssignale nutzen. Einwilligungsbasierte Empfehlungen lassen sich in den Einstellungen abschalten oder zurücksetzen. Für die Ortssuche steht die manuelle Eingabe zur Verfügung. GPS wird nach einer gesonderten Freigabe verwendet. Einstellungsentscheidungen treffen Menschen."],
      ["Empfänger, Dienste und Übermittlungen", "Arbeitgeber verarbeiten die ihnen übermittelten Daten für ihr eigenes Bewerbungsverfahren. Zugriff können außerdem für ihren Aufgabenbereich befugte Mitarbeitende und beauftragte Anbieter etwa für Hosting, E-Mail, Medienverarbeitung und bei Freischaltung für Zahlungen, Identitätsprüfung, Signaturen, Benachrichtigungen oder Assistenz erhalten. Die eingesetzten Anbieter, Verarbeitungsorte und Schutzmaßnahmen für Übermittlungen ins Ausland werden anhand der tatsächlichen Produktionskonfiguration vor Inkrafttreten bestätigt."],
      ["Speicherung und Gerätezugriff", "Wir speichern Daten für den jeweiligen Zweck, die Abwicklung offener Vorgänge, erforderliche Aufbewahrungspflichten und die Geltendmachung oder Abwehr von Ansprüchen. Für Sicherheits- und Supportdaten gelten zweckgebundene Fristen. Die konkreten Fristen und Löschabläufe werden vor Inkrafttreten bestätigt. Notwendige Browser-Cookies und mobile Sitzungsspeicher ermöglichen Anmeldung und Sicherheit. Sprache und Darstellungsmodus werden auf deinem Gerät gespeichert."],
      ["Deine Rechte", "Je nach anwendbarem Recht bestehen insbesondere Rechte auf Auskunft, Berichtigung, Löschung, Einschränkung, Datenübertragbarkeit und Widerspruch. Du kannst Einwilligungen für die Zukunft widerrufen und dich bei der zuständigen Datenschutzaufsicht beschweren. Die Plattform bietet Datenexport und Kontolöschung in den Einstellungen. Für offene Vorgänge und gesetzliche Pflichten können einzelne Informationen weiterhin benötigt werden."],
    ],
    en: [
      ["Controller and contact", "This draft identifies A+ Solution GmbH, Carl-Sonnenschein-Straße 57, 65936 Frankfurt am Main, as the proposed operator. Company contact and registration details appear in the legal notice. The VideoJob controller role and dedicated privacy contact will be confirmed before this policy takes effect."],
      ["Data we process", "We process contact and login information, age band, account role and language. Depending on your use, we also process work history, qualifications, location and job preferences, CVs, certificates, profile photos and videos, applications, messages, interviews, shifts, contract documents, reports, support requests and billing records. Session and security events help protect accounts and the service."],
      ["Purposes and legal bases", "We use information to provide accounts, applications and requested services under a contract or at your request before entering a contract (GDPR Article 6(1)(b)). Abuse prevention, service security and moderation serve our legitimate interest in a safe service (point (f)). Required records are kept for legal obligations (point (c)). Optional processing that requires consent is presented separately (point (a)). The Swiss FADP applies where relevant."],
      ["Visibility, recommendations and location", "Your settings determine profile visibility. Application documents are available to authorized people handling the vacancy to the extent you share them. Recommendations may use job preferences and permitted interaction signals. You can turn off or reset consent-based recommendations in settings. You can enter a location manually. GPS requires a separate permission. People make hiring decisions."],
      ["Recipients, providers and transfers", "Employers process the information they receive for their own recruitment purposes. Access may also be available to authorized staff and service providers for hosting, email and media processing, and when enabled for payments, identity verification, signatures, notifications or assistance. The actual providers, processing locations and safeguards for international transfers will be confirmed before this policy takes effect."],
      ["Retention and device storage", "We retain data for its stated purpose, to handle outstanding matters, comply with retention obligations and establish or defend legal claims. Security and support data have purpose-limited retention. Specific periods and deletion procedures will be confirmed before this policy takes effect. Essential cookies and mobile session storage enable sign-in and security. Language and display preferences are stored on your device."],
      ["Your rights", "Depending on applicable law, you may have rights of access, correction, erasure, restriction, portability and objection. You may withdraw consent for future processing and complain to the competent data protection authority. Use the settings to request an export or delete your account. Some information may still be needed to resolve open matters or comply with legal obligations."],
    ],
  },
  impressum: {
    title: "Impressum",
    englishTitle: "Legal notice",
    de: [
      ["Unternehmensangaben", "A+ Solution GmbH · Carl-Sonnenschein-Straße 57 · 65936 Frankfurt am Main · Deutschland"],
      ["Vertretung und Register", "Geschäftsführer: Ashkan Asadian Ghahferokhi · Amtsgericht Frankfurt am Main, HRB 128570 · Umsatzsteuer-Identifikationsnummer: DE296290089"],
      ["Kontakt", "Telefon: +49 69 21000418 · E-Mail: info@aplus-solution.de"],
      ["Geltung für VideoJob", "Die Unternehmensdaten sind veröffentlicht. Die Zuordnung zu VideoJob und Angaben zu gegebenenfalls anwendbaren Aufsichts- und Schlichtungsstellen sind Gegenstand der abschließenden Freigabe."],
    ],
    en: [
      ["Company details", "A+ Solution GmbH · Carl-Sonnenschein-Straße 57 · 65936 Frankfurt am Main · Germany"],
      ["Management and registration", "Managing director: Ashkan Asadian Ghahferokhi · Local Court of Frankfurt am Main, HRB 128570 · VAT identification number: DE296290089"],
      ["Contact", "Telephone: +49 69 21000418 · Email: info@aplus-solution.de"],
      ["Application to VideoJob", "The company details are published. Confirmation of the company's role for VideoJob and of any applicable supervisory and dispute resolution information is part of final approval."],
    ],
  },
} satisfies Record<string, LegalPage>;

export type LegalPath = keyof typeof legalPages;

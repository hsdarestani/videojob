"""Job-related German and English role terms used in the two discovery lists."""

import re


GROUPS = (
    ("software developer", "softwareentwickler", "softwareentwicklerin", "software engineer", "full stack developer"),
    ("graphic designer", "grafikdesigner", "grafikdesignerin", "grafikdesign", "graphic design"),
    ("cook", "kitchen chef", "koch", "köchin"),
    ("nurse", "registered nurse", "pflegefachkraft", "krankenpfleger", "krankenpflegerin"),
    ("accountant", "buchhalter", "buchhalterin", "buchhaltung", "accounting"),
    ("warehouse worker", "lagerarbeiter", "lagerarbeiterin", "lagerhelfer", "lagerhelferin"),
    ("electrician", "elektriker", "elektrikerin", "elektroniker", "elektronikerin"),
    ("driver", "berufskraftfahrer", "berufskraftfahrerin", "truck driver", "lkw-fahrer", "lkw-fahrerin"),
    ("customer service", "kundenservice", "kundendienst"),
    ("project manager", "projektleiter", "projektleiterin", "projektmanager", "projektmanagerin"),
    ("video editor", "video editorin", "videoschnitt", "filmeditor", "filmeditorin"),
)


def pattern(terms):
    """Use complete role terms and preserve literal punctuation in job titles."""
    alternatives = "|".join(re.escape(term) for term in terms)
    return rf"(?:^|\W)(?:{alternatives})(?:\W|$)"


def related(text):
    value = text.strip().lower()
    if not value:
        return ()
    return tuple(
        term for group in GROUPS if re.search(pattern(group), value) for term in group
    )

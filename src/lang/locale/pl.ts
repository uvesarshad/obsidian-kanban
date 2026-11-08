// język polski
import { Lang } from './en';

const lang: Partial<Lang> = {
  // Fork additions (machine-translated; please review)
  'Open card': 'Otwórz kartę',
  'Edit': 'Edytuj',
  'Preview': 'Podgląd',
  'Remove tag': 'Usuń tag',
  'Add assignee': 'Dodaj osobę przypisaną',
  'Previous card': 'Poprzednia karta',
  'Next card': 'Następna karta',
  'Keep my version': 'Zachowaj moją wersję',
  'Keep the other version': 'Zachowaj drugą wersję',
  'Copy mine to clipboard': 'Skopiuj moją wersję do schowka',
  'This card changed while you were editing it.':
    'Ta karta została zmieniona podczas jej edytowania.',
  'Choose which version to keep.': 'Wybierz, którą wersję zachować.',
  'This card was removed while the popup was open. Your text was copied to the clipboard.':
    'Ta karta została usunięta, gdy okno było otwarte. Twój tekst został skopiowany do schowka.',
  'Your text was copied to the clipboard.': 'Twój tekst został skopiowany do schowka.',
  'Could not copy to the clipboard. Your text:': 'Nie udało się skopiować do schowka. Twój tekst:',
  'Card template…': 'Szablon karty…',
  'Lines after the first title line: notes and `- [ ]` checklist items':
    'Linie po pierwszej linii tytułu: notatki i elementy listy kontrolnej `- [ ]`',
  'Clear': 'Wyczyść',
  'Export cards to a note': 'Eksportuj karty do notatki',
  'Overwrite the existing note?': 'Nadpisać istniejącą notatkę?',
  'Overwrite': 'Nadpisz',
  'Cards exported': 'Karty wyeksportowane',
  'Compact cards': 'Kompaktowe karty',
  'Expand cards': 'Rozwiń karty',
  'List has reached its card limit': 'Lista osiągnęła limit kart',
  'List is over its card limit': 'Lista przekroczyła limit kart',
  'Card title': 'Tytuł karty',
  'Notes': 'Notatki',
  'Add notes...': 'Dodaj notatki...',
  'Checklist': 'Lista kontrolna',
  'Checklist item': 'Element listy kontrolnej',
  'Add checklist item': 'Dodaj element listy kontrolnej',
  'Clicking a card': 'Kliknięcie karty',
  'Controls what happens when you click a card. In "popup" mode, edit inline from the card menu; in the other mode, double-click a card to edit it inline.':
    'Określa, co się dzieje po kliknięciu karty. W trybie „okno” edytuj w miejscu z menu karty; w drugim trybie kliknij kartę dwukrotnie, aby edytować ją w miejscu.',
  'Open the card popup': 'Otwórz okno karty',
  'Do nothing (double-click to edit inline)':
    'Nic nie rób (kliknij dwukrotnie, aby edytować w miejscu)',
  'Card display': 'Wyświetlanie kart',
  'Summary shows only the first line of each card with small badges for its checklist and notes. Full shows the whole card.':
    'Podsumowanie pokazuje tylko pierwszą linię każdej karty z małymi znacznikami listy kontrolnej i notatek. Pełny pokazuje całą kartę.',
  'Summary (title and badges)': 'Podsumowanie (tytuł i znaczniki)',
  'Full (show the whole card)': 'Pełny (pokaż całą kartę)',
  '{done} of {total} checklist items done': 'Ukończono {done} z {total} elementów listy kontrolnej',
  'Has notes': 'Ma notatki',
  'Record when a card was last moved': 'Zapisuj, kiedy karta została ostatnio przeniesiona',
  'When toggled, the date and time a card was last moved between lists is recorded.':
    'Po włączeniu zapisywana jest data i godzina ostatniego przeniesienia karty między listami.',
};

export default lang;

// 繁體中文
import { Lang } from './en';

const lang: Partial<Lang> = {
  // Fork additions (machine-translated; please review)
  'Open card': '開啟卡片',
  Edit: '編輯',
  Preview: '預覽',
  'Remove tag': '移除標籤',
  'Add assignee': '新增負責人',
  'Previous card': '上一張卡片',
  'Next card': '下一張卡片',
  'Keep my version': '保留我的版本',
  'Keep the other version': '保留另一個版本',
  'Copy mine to clipboard': '將我的版本複製到剪貼簿',
  'This card changed while you were editing it.': '此卡片在你編輯時已變更。',
  'Choose which version to keep.': '請選擇要保留的版本。',
  'This card was removed while the popup was open. Your text was copied to the clipboard.':
    '彈出視窗開啟期間此卡片已被移除。你的文字已複製到剪貼簿。',
  'Your text was copied to the clipboard.': '你的文字已複製到剪貼簿。',
  'Could not copy to the clipboard. Your text:': '無法複製到剪貼簿。你的文字：',
  'Card template…': '卡片範本…',
  'Lines after the first title line: notes and `- [ ]` checklist items':
    '標題行之後的行：備註與 `- [ ]` 清單項目',
  Clear: '清除',
  'Export cards to a note': '將卡片匯出為筆記',
  'Overwrite the existing note?': '要覆寫現有筆記嗎？',
  Overwrite: '覆寫',
  'Cards exported': '卡片已匯出',
  'Compact cards': '精簡卡片',
  'Expand cards': '展開卡片',
  'List has reached its card limit': '列表已達卡片數量上限',
  'List is over its card limit': '列表已超出卡片數量上限',
  'Card title': '卡片標題',
  Notes: '備註',
  'Add notes...': '新增備註...',
  Checklist: '清單',
  'Checklist item': '清單項目',
  'Add checklist item': '新增清單項目',
  'Clicking a card': '點擊卡片',
  'Controls what happens when you click a card. In "popup" mode, edit inline from the card menu; in the other mode, double-click a card to edit it inline.':
    '控制點擊卡片時的行為。在 "popup" 模式下，可從卡片選單就地編輯；在其他模式下，按兩下卡片即可就地編輯。',
  'Open the card popup': '開啟卡片彈出視窗',
  'Do nothing (double-click to edit inline)': '不執行任何動作（按兩下可就地編輯）',
  'Card display': '卡片顯示',
  'Summary shows only the first line of each card with small badges for its checklist and notes. Full shows the whole card.':
    '摘要只顯示每張卡片的第一行，並以小徽章顯示其清單與備註。完整模式顯示整張卡片。',
  'Summary (title and badges)': '摘要（標題與徽章）',
  'Full (show the whole card)': '完整（顯示整張卡片）',
  '{done} of {total} checklist items done': '已完成 {done}/{total} 個清單項目',
  'Has notes': '有備註',
  'Record when a card was last moved': '記錄卡片最後移動的時間',
  'When toggled, the date and time a card was last moved between lists is recorded.':
    '開啟後，會記錄卡片最後一次在列表間移動的日期與時間。',
};

export default lang;

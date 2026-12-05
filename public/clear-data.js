/** Exact PERSONAL GRAVITY business namespaces. Do not clear the entire origin. */
export function isPersonalGravityBusinessKey(key) {
  return /^(?:pg_atlas21_|pg_questionnaire_|pg_pairing_v1_|pg_v[123]_(?:personal_archive|share_records)$|pg_v4_(?:track|classification)_)/.test(key)
}
export function clearPersonalGravityData(storages) {
  let removed = 0
  for (const storage of storages) {
    const keys = []
    for (let index = 0; index < storage.length; index++) {
      const key = storage.key(index)
      if (key && isPersonalGravityBusinessKey(key)) keys.push(key)
    }
    for (const key of keys) {
      storage.removeItem(key)
      if (storage.getItem(key) !== null) throw new Error('有记录未能移除，请检查浏览器存储权限。')
      removed++
    }
  }
  return removed
}
const button = typeof document === 'undefined' ? null : document.getElementById('clear-records')
button?.addEventListener('click', () => {
  const status = document.getElementById('cleanup-status')
  button.disabled = true
  try {
    const count = clearPersonalGravityData([localStorage, sessionStorage])
    status.textContent = `已清空本机 ${count} 条本站业务记录。答题、画像、主题曲选择、邀请凭证及配对收藏已移除。`
    document.getElementById('return-home').hidden = false
    button.textContent = '本机记录已清空'
  } catch (error) {
    status.textContent = error instanceof Error ? error.message : '浏览器阻止了清理，请检查存储权限后重试。'
    button.disabled = false
  }
})

import * as XLSX from 'xlsx'

export function buildExportRows(responses = [], { onlyValid = true } = {}) {
  const filtered = onlyValid
    ? responses.filter((r) => r.validity_status === 'valid' && r.is_completed)
    : responses

  return filtered.map((r) => {
    const tel = r.telemetry_log || {}
    const expTel = tel.experiment || {}
    const ctrlTel = tel.control || {}

    const preAcc = r.pre_acc ?? ''
    const postAcc = r.post_acc ?? ''
    const preTime = r.pre_time_s ?? ''
    const postTime = r.post_time_s ?? ''
    const preAnx = r.pre_anxiety_total ?? ''
    const postAnx = r.anxiety_total ?? ''

    return {
      respondent_code: r.respondent_code,
      group: r.group_type === 'experiment' ? 1 : 0,
      group_label: r.group_type,
      assignment_mode: r.assignment_mode,
      is_active_student: r.is_active_student ? 1 : 0,
      semester: r.semester ?? '',
      campus: r.campus ?? '',
      prodi_raw: r.prodi_raw ?? '',
      prodi_normalized: r.prodi_normalized || r.prodi_raw || '',
      screening_passed: r.screening_passed ? 1 : 0,
      screening_score: r.screening_score ?? '',
      pre_acc: preAcc,
      pre_time_s: preTime,
      pre_anxiety_total: preAnx,
      learning_time_s: r.learning_time_s ?? '',
      learning_completed: r.learning_completed ? 1 : 0,
      exp_hotspot_clicks: expTel.hotspotClicksTotal ?? 0,
      exp_pip_replays: expTel.pipReplays ?? 0,
      exp_copy_clicks: expTel.copyClicks ?? 0,
      exp_toggle_clicks: expTel.toggleClicks ?? 0,
      ctrl_pause_count: ctrlTel.pauseCount ?? 0,
      ctrl_rewind_count: ctrlTel.rewindCount ?? 0,
      ctrl_scrub_count: ctrlTel.scrubCount ?? 0,
      ctrl_max_watch_pct: ctrlTel.maxWatchPct ?? 0,
      ctrl_focus_time_s: ctrlTel.focusTimeSeconds ?? 0,
      post_acc: postAcc,
      post_time_s: postTime,
      delta_acc: preAcc !== '' && postAcc !== '' ? Number((postAcc - preAcc).toFixed(2)) : '',
      delta_time_s: preTime !== '' && postTime !== '' ? Number(postTime - preTime) : '',
      tlx_mental: r.tlx_mental ?? '',
      tlx_physical: r.tlx_physical ?? '',
      tlx_temporal: r.tlx_temporal ?? '',
      tlx_performance: r.tlx_performance ?? '',
      tlx_effort: r.tlx_effort ?? '',
      tlx_frustration: r.tlx_frustration ?? '',
      tlx_raw_mean: r.tlx_raw_mean ?? '',
      tlx_weighted: r.tlx_weighted ?? '',
      anxiety_total: postAnx,
      delta_anxiety: preAnx !== '' && postAnx !== '' ? Number((postAnx - preAnx).toFixed(2)) : '',
      validity_status: r.validity_status,
      exclusion_note: r.exclusion_note ?? '',
      is_completed: r.is_completed ? 1 : 0,
      completed_at: r.completed_at ?? ''
    }
  })
}

export function exportRespondentsToXlsx(
  responses,
  { onlyValid = true, filename = 'arahbelajar_dataset_pkm_rsh.xlsx' } = {}
) {
  const rows = buildExportRows(responses, { onlyValid })
  const ws = XLSX.utils.json_to_sheet(rows)
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Data_PKM_RSH')
  XLSX.writeFile(wb, filename)
}

export function exportRespondentsToCsv(
  responses,
  { onlyValid = true, filename = 'arahbelajar_dataset_pkm_rsh.csv' } = {}
) {
  const rows = buildExportRows(responses, { onlyValid })
  const ws = XLSX.utils.json_to_sheet(rows)
  const csv = '\uFEFF' + XLSX.utils.sheet_to_csv(ws)
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

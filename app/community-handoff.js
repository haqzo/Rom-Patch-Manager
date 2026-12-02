const root = 'https://github.com/haqzo/Rom-Patch-Manager';
export const submissionPrefix = '[RPM submission] ';
const marker = '<!-- rpm-submission:v1 -->';
export function submissionHandoff(packet, filename) {
  const title = submissionPrefix + (packet.title || packet.record.name).slice(0,100);
  const raw = JSON.stringify(packet);
  const info = `${marker}\nCreator: ${packet.creator}\nCategory: ${packet.kind || packet.record.family}\n\nFor maintainer review.\n\n`;
  const create = body => root + '/issues/new?' + new URLSearchParams({ title, body }).toString();
  const inline = packet.model ? '' : create(info + '```rpm-json\n' + raw.replaceAll('`', '\\u0060') + '\n```');
  const attachment = !!packet.model || inline.length > 7000;
  return { attachment, raw, url: attachment ? create(info + 'Attach `' + filename + '` before clicking Create.') : inline };
}

export function submissionIssues(issues) {
  return (Array.isArray(issues) ? issues : []).slice(0, 60).filter(issue =>
    !issue.pull_request && Number.isSafeInteger(issue.number) && issue.number > 0 &&
    typeof issue.title === 'string' && issue.title.startsWith(submissionPrefix) &&
    typeof issue.body === 'string' && issue.body.length <= 65536 && issue.body.includes(marker)
  ).map(issue => ({ number:issue.number, title:issue.title.slice(0,140),
    url:root + '/issues/' + issue.number,
    inline: /^\x60{3}rpm-json\n([^\n]+)\n\x60{3}$/m.exec(issue.body)?.[1] }));
}

export async function fetchSubmissionIssues() {
  const response = await fetch('https://api.github.com/repos/haqzo/Rom-Patch-Manager/issues?state=open&per_page=60', {
    credentials:'omit', redirect:'error', headers:{ Accept:'application/vnd.github+json' }
  });
  if (!response.ok) throw new Error('Public GitHub issue listing is unavailable. You can still import a submission file.');
  return submissionIssues(await response.json());
}

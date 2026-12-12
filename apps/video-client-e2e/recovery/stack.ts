import { execFileSync } from 'node:child_process';
export function container(
  service: 'db' | 'videos' | 'video-transcoder-worker'
) {
  const project = process.env['SIGNAL_HOUSE_RECOVERY_PROJECT'];
  if (
    !project ||
    !/^(video-journey-[0-9]+|signal-v2-test|signal-v3-test)$/.test(project)
  )
    throw new Error('Use an isolated video journey project');
  const name = project + '-' + service + '-1';
  const labels = JSON.parse(
    execFileSync(
      'docker',
      ['inspect', '--format', '{{json .Config.Labels}}', name],
      { encoding: 'utf8' }
    )
  );
  if (
    labels['com.docker.compose.project'] !== project ||
    labels['com.docker.compose.service'] !== service ||
    !labels['com.docker.compose.project.config_files']
      .split(',')
      .some((file: string) => file.endsWith('/e2e/video-journey.yaml'))
  )
    throw new Error('Unexpected Docker project');
  return name;
}
export function docker(...args: string[]) {
  return execFileSync('docker', args, {
    encoding: 'utf8',
    timeout: 20000,
  }).trim();
}

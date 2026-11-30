/** Canvas uses the same workflow contracts as the standalone CLI. */
import { buildPlan, estimateItems, generationTasks } from './product_video_workflow.mjs';

try {
  let request = '';
  process.stdin.setEncoding('utf8');
  for await (const chunk of process.stdin) request += chunk;
  const { stage, data } = JSON.parse(request);
  let result;
  if (stage === 'prepare') {
    const plan = buildPlan(data.config, data.capabilities);
    result = { ...plan, estimateItems: estimateItems(plan) };
  } else if (stage === 'generate') {
    result = generationTasks(data.plan, data.planning)[0];
  } else {
    throw Error('Unsupported product video skill stage.');
  }
  process.stdout.write(JSON.stringify({ result }));
} catch (error) {
  const message = error instanceof Error ? error.message : 'Unable to prepare product video.';
  process.stdout.write(JSON.stringify({ error: message }));
}

function compareList(label, expected, actual) {
  const missing = expected.filter((item) => !actual.includes(item));
  const extra = actual.filter((item) => !expected.includes(item));

  if (missing.length === 0 && extra.length === 0) {
    return [];
  }

  const errors = [];
  if (missing.length > 0) {
    errors.push(`${label} missing: ${missing.join(', ')}`);
  }
  if (extra.length > 0) {
    errors.push(`${label} unexpected: ${extra.join(', ')}`);
  }
  return errors;
}

function compareRequiredList(label, expected, actual) {
  const missing = expected.filter((item) => !actual.includes(item));
  if (missing.length === 0) {
    return [];
  }

  return [`${label} missing: ${missing.join(', ')}`];
}

function normalizeInventoryApp(app) {
  return {
    ...app,
    ID: app.ID || app.id,
    BuildAppID: app.BuildAppID || app.buildAppId,
    ComposeServiceName: app.ComposeServiceName || app.composeServiceName,
    Dockerfile: app.Dockerfile || app.dockerfile,
    ImageName: app.ImageName || app.imageName,
    K8sManifestPath: app.K8sManifestPath || app.k8sManifestPath,
  };
}

export function normalizeDeploymentInventory(inventory) {
  return {
    ...inventory,
    apps: (inventory.apps || []).map((app) => normalizeInventoryApp(app)),
  };
}

function readStaticMatrixApps(job) {
  const include = job?.strategy?.matrix?.include;
  if (!Array.isArray(include)) {
    return null;
  }

  return include
    .map((entry) => entry?.app)
    .filter((app) => typeof app === 'string')
    .sort();
}

function hasDynamicMatrixResolver(job) {
  return (job?.steps ?? []).some(
    (step) =>
      typeof step?.run === 'string' &&
      ((step.run.includes('resolveDockerBuildMatrix') &&
        step.run.includes('plan.buildApps')) ||
        (step.run.includes('resolve-docker-changes.mjs') &&
          step.run.includes('--plan-file')))
  );
}

export function validateDockerWorkflowMatrix(
  label,
  workflow,
  producerJobName,
  consumerJobName,
  expectedApps
) {
  const producerJob = workflow?.jobs?.[producerJobName];
  const consumerJob = workflow?.jobs?.[consumerJobName];
  const staticMatrixApps = readStaticMatrixApps(consumerJob);

  if (staticMatrixApps) {
    return compareList(`${label} matrix apps`, expectedApps, staticMatrixApps);
  }

  const matrix = consumerJob?.strategy?.matrix;
  const dynamicMatrixOutput = new RegExp(
    `needs\\.${producerJobName}\\.outputs\\.[A-Za-z0-9_]*matrix`
  );
  const matrixValues =
    matrix == null
      ? []
      : typeof matrix === 'string'
      ? [matrix]
      : Object.values(matrix);
  const hasDynamicRef = matrixValues.some(
    (value) => typeof value === 'string' && dynamicMatrixOutput.test(value)
  );
  const planner = producerJob?.steps?.find(
    (step) => step.run?.trim() === 'node scripts/ci-image-plan.mjs'
  );
  if (planner?.id) {
    const wiring = {
      image_check: ['image_check_matrix', 'changed_matrix'],
      publish_images: ['publish_matrix', 'publish_matrix'],
    }[consumerJobName];
    if (wiring) {
      const [output, source] = wiring;
      if (
        producerJob.outputs?.[output] ===
          '${{ steps.' + planner.id + '.outputs.' + source + ' }}' &&
        matrix ===
          '${{ fromJson(needs.' +
            producerJobName +
            '.outputs.' +
            output +
            ') }}'
      )
        return [];
      return [label + ' must consume the image planner ' + source + ' output'];
    }
  }
  if (hasDynamicRef && hasDynamicMatrixResolver(producerJob)) {
    return [];
  }

  return [
    `${label} matrix configuration must use either a static include list or ${producerJobName} dynamic matrix output`,
  ];
}

export function validateComposeImageNames(
  expectedImageNames,
  composeImageNames
) {
  return compareRequiredList(
    'docker-compose image names',
    expectedImageNames,
    composeImageNames
  );
}

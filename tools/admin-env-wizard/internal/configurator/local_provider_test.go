package configurator

import (
	"github.com/cjrutherford/optimistic-tanuki/admin-env-wizard/internal/catalog"
	"github.com/cjrutherford/optimistic-tanuki/admin-env-wizard/internal/output"
	"path/filepath"
	"strings"
	"testing"
)

func TestLocalComposeDefaultValidatesAndGenerates(t *testing.T) {
	root := t.TempDir()
	docPath := writeTempFile(t, root, "deployment.yaml", `version: v1alpha1
environment:
  name: fresh-local
  targets: [compose]
  composeMode: image
  provider: local
  imageOwner: cjrutherford
  defaultTag: latest
  infra: [postgres, redis]
  services: [gateway, authentication, profile, permissions]
gateway:
  publicUrl: http://localhost:3000
  internalUrl: http://gateway:3000
apps: []
`)
	sec := writeTempFile(t, root, "secrets.env", "JWT_SECRET=fixture-only\nPOSTGRES_PASSWORD=fixture-only\n")
	doc, secrets, err := LoadDeploymentConfig(docPath, sec)
	if err != nil {
		t.Fatal(err)
	}
	for _, issue := range ValidateDeploymentArtifacts(doc, secrets, catalog.DefaultCatalog()) {
		if issue.Severity == "error" {
			t.Fatalf("validation: %s", issue.Message)
		}
	}
	_, err = GenerateDeploymentArtifacts(doc, secrets, catalog.DefaultCatalog(), output.NewWriter(filepath.Join(root, "out")))
	if err != nil {
		t.Fatal(err)
	}
}

func TestProviderValidationRejectsUnsupportedAndLocalKubernetes(t *testing.T) {
	for _, tc := range []struct {
		provider string
		targets  []string
	}{{"unsupported", []string{"compose"}}, {"local", []string{"k8s"}}} {
		doc := &DeploymentConfig{Version: "v1alpha1", Environment: DeploymentEnvironment{Name: "test", Provider: tc.provider, Targets: tc.targets}}
		found := false
		for _, issue := range ValidateDeploymentArtifacts(doc, nil, catalog.DefaultCatalog()) {
			if issue.Severity == "error" && strings.Contains(issue.Message, "provider") {
				found = true
			}
		}
		if !found {
			t.Errorf("expected provider validation error for %s %v", tc.provider, tc.targets)
		}
	}
}

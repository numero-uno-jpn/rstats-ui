import { describe, expect, it } from "vitest";
import {
  APP_MODEL_RESULT_KINDS,
  EMMEANS_CONSUMER_MODEL_KINDS,
  EMMEANS_FIT_KINDS,
  EMMEANS_OBJECT_KINDS,
  EMTRENDS_FIT_KINDS,
  JOINT_TESTS_OBJECT_KINDS,
  NA_RESID_CONSUMER_MODEL_KINDS,
  NA_RESID_FIT_KINDS,
  REF_GRID_FIT_KINDS,
  modelResultKindsFromTypeText,
} from "../examples/ui-generated-app/model-registry.js";

describe("broad model-result consumer allowlists", () => {
  it("keeps each emmeans-family consumer aligned with its documented input contract", () => {
    expect(EMMEANS_CONSUMER_MODEL_KINDS.emmeans).toBe(EMMEANS_OBJECT_KINDS);
    expect(EMMEANS_CONSUMER_MODEL_KINDS.emmipData).toBe(EMMEANS_OBJECT_KINDS);
    expect(EMMEANS_CONSUMER_MODEL_KINDS.emtrends).toBe(EMTRENDS_FIT_KINDS);
    expect(EMMEANS_CONSUMER_MODEL_KINDS.refGrid).toBe(REF_GRID_FIT_KINDS);
    expect(EMMEANS_CONSUMER_MODEL_KINDS.jointTests).toBe(JOINT_TESTS_OBJECT_KINDS);

    expect(EMMEANS_FIT_KINDS).toEqual([
      "lm", "aov", "glm", "manova", "lmer", "glmer", "clm", "clmm", "polr", "coxph", "coxme",
    ]);
    expect(EMMEANS_OBJECT_KINDS).toContain("emmprep");
    expect(EMMEANS_OBJECT_KINDS).toContain("emmGrid");
    expect(EMTRENDS_FIT_KINDS).toContain("emmprep");
    expect(EMTRENDS_FIT_KINDS).not.toContain("emmGrid");
    expect(REF_GRID_FIT_KINDS).not.toContain("emmGrid");
    expect(JOINT_TESTS_OBJECT_KINDS).toContain("emmGrid");
  });

  it("limits naResid to registered fitted-model kinds, not grids or plot artifacts", () => {
    expect(NA_RESID_CONSUMER_MODEL_KINDS.naResid).toBe(NA_RESID_FIT_KINDS);
    expect(NA_RESID_FIT_KINDS).toContain("lm");
    expect(NA_RESID_FIT_KINDS).toContain("lmer");
    expect(NA_RESID_FIT_KINDS).toContain("betareg");
    expect(NA_RESID_FIT_KINDS).toContain("multinom");
    expect(NA_RESID_FIT_KINDS).toContain("glmnet");
    expect(NA_RESID_FIT_KINDS).not.toContain("cuminc");
    expect(NA_RESID_FIT_KINDS).not.toContain("forecastArima");
    expect(NA_RESID_FIT_KINDS).not.toContain("emmGrid");
    expect(NA_RESID_FIT_KINDS).not.toContain("emmprep");
    expect(NA_RESID_FIT_KINDS).not.toContain("roc");
    expect(NA_RESID_FIT_KINDS).not.toContain("qcc");
    expect(NA_RESID_FIT_KINDS.every((kind) =>
      (APP_MODEL_RESULT_KINDS as readonly string[]).includes(kind))).toBe(true);
  });

  it("uses exact type aliases where available and leaves broad object types to explicit maps", () => {
    expect(modelResultKindsFromTypeText("LmerResult")).toEqual(["lmer"]);
    expect(modelResultKindsFromTypeText("GlmerResult | LmerResult | GlmResult"))
      .toEqual(["glmer", "lmer", "glm"]);
    expect(modelResultKindsFromTypeText("object")).toBeUndefined();
  });
});

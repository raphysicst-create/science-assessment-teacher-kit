import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import OfficialSources from "../app/sources/OfficialSources";
import PublicationSnapshot from "../app/sources/PublicationSnapshot";
import { DATA_UPDATED_LABEL, SITE_NAME } from "../app/lib/site";

const payload = {
  schema_version: "1.0.0",
  verified_on: "2026-08-10",
  interpretation: "공식 기준과 학교 사례는 서로 다른 근거다.",
  layers: [
    { level: 1, label: "국가 교육과정 원문", purpose: "성취기준 원문 확인", authority: "교육부 고시" },
    { level: 2, label: "공식 성취수준·평가기준", purpose: "평가 방향 확인", authority: "NCIC" },
    { level: 3, label: "학교 수행평가 운영 사례", purpose: "실제 운영 확인", authority: "학교알리미" },
  ],
  sources: [
    {
      source_id: "source-1",
      layer: 1,
      curriculum: "2022",
      provider: "교육부",
      title: "2022 개정 과학과 교육과정",
      document_type: "국가 교육과정",
      publication_date: "2022-12-22",
      identifier: "교육부 고시 제2022-33호",
      url: "https://www.moe.go.kr/example",
      verification_status: "official_landing_page_verified",
      service_use: "성취기준 원문 확인",
      redistribution: "링크만 제공",
    },
  ],
};

describe("OfficialSources", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("renders authority layers and official links from the API", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => payload }));
    render(<OfficialSources />);

    expect(screen.getByRole("status").textContent).toContain("공식 출처 체계를 확인");
    await waitFor(() => expect(screen.getByRole("heading", { name: "자료의 권위와 쓰임을 구분합니다" })).not.toBeNull());
    expect(screen.getAllByText("학교 수행평가 운영 사례")).toHaveLength(2);
    expect(screen.getByText("교육부 고시 제2022-33호")).not.toBeNull();
    expect(screen.getByRole("link", { name: /공식 자료 확인/ }).getAttribute("href")).toBe("https://www.moe.go.kr/example");
  });

  it("학교 자료가 많아도 한 쪽만 그리고, 이름으로 찾고 쪽을 넘긴다", async () => {
    const schools = Array.from({ length: 3170 }, (_, index) => ({
      ...payload.sources[0],
      source_id: `school-${index}`,
      layer: 3,
      provider: "학교알리미",
      title: `가상${index}중학교 교수학습 및 평가 운영 계획`,
      identifier: "",
      verification_status: "collected_metadata",
    }));
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ ...payload, verified_on: "", sources: [...payload.sources, ...schools] }),
    }));
    render(<OfficialSources />);

    const group = await screen.findByRole("region", { name: "학교 수행평가 운영 사례" });
    expect(within(group).getAllByRole("listitem")).toHaveLength(12);
    expect(within(group).getAllByText("학교알리미 공시 정보로 수집")).toHaveLength(12);
    expect(screen.queryByText(/collected_metadata/)).toBeNull();
    expect(within(group).queryByText("식별자")).toBeNull();
    expect(screen.getByText("출처 3,171건")).not.toBeNull();
    expect(screen.getByText("아직 등록한 자료가 없습니다.")).not.toBeNull();

    fireEvent.click(within(group).getByRole("button", { name: "다음 →" }));
    expect(within(group).getByRole("heading", { name: /가상12중학교/ })).not.toBeNull();

    fireEvent.change(within(group).getByLabelText("학교 이름으로 찾기"), { target: { value: " 가상3169중학교 " } });
    expect(within(group).getAllByRole("listitem")).toHaveLength(1);
    expect(within(group).getByRole("status").textContent).toBe("1건");
    expect(within(group).queryByRole("navigation")).toBeNull();

    fireEvent.change(within(group).getByLabelText("학교 이름으로 찾기"), { target: { value: "없는학교" } });
    expect(within(group).getByText("찾는 이름의 자료가 없습니다.")).not.toBeNull();
  });
});

describe("PublicationSnapshot", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("공개 확정 항목과 검토 중 제외 항목을 구분해 보여 준다", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        product: SITE_NAME,
        curricula: ["2022 개정"],
        development_phase: "과학 수행평가 원문 탐색기",
        data_policy: "검토 구간만 공개",
        catalog_ready: true,
        catalog_cases: 2,
        catalog_subject_groups: 1,
        public_cases: 2,
        public_schools: 3161,
        public_items: 4,
        excluded_items: 3,
        excluded_reasons: {
          bundle_review: 1,
          source_mismatch_review: 1,
          table_structure_review: 1,
        },
      }),
    }));

    render(<PublicationSnapshot />);
    await waitFor(() => expect(screen.getByText("4")).not.toBeNull());
    expect(screen.getByText("3")).not.toBeNull();
    expect(screen.getByText("자료가 실린 학교").parentElement?.textContent).toBe("자료가 실린 학교3,161곳");
    expect(screen.getByText(`공개 검증 현황 · ${DATA_UPDATED_LABEL} 기준`)).not.toBeNull();
    expect(screen.getByText("원문 구간 경계 재검토")).not.toBeNull();
    expect(screen.getByText("검토 중 항목은 공개 검색에서 제외합니다.")).not.toBeNull();
  });
});

// Science reference search contract and user interactions. Verify: npm run test:web.
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ReferenceExplorer from "../app/references/ReferenceExplorer";
import ReferenceCard from "../app/references/ReferenceCard";
import CasesExplorer from "../app/cases/CasesExplorer";
import type { AxisValue, ScienceReferenceItem, ScienceReferenceResponse } from "../app/lib/catalog-api";
import { readReferenceFilters } from "../app/references/reference-filters";

const navigation = vi.hoisted(() => ({ replace: vi.fn(), query: "" }));
vi.mock("next/navigation", () => ({
  useRouter: () => navigation,
  useSearchParams: () => new URLSearchParams(navigation.query),
}));

const ACTIVITY_IDS = ["inquiry", "experiment", "writing", "making", "analysis", "explanation", "presentation", "measurement", "process", "problem_solving"];

function axis(value: string, label: string, basis = "checkbox", evidence = "☑실험·실습"): AxisValue {
  return { value, label, basis, evidence, locator: { table: 2, row: 1 } };
}

function referenceItem(item_id = "item-1"): ScienceReferenceItem {
  return {
    item_id, case_id: "case-1", order: 1, title: `열 이동 실험 ${item_id}`, title_raw: "열 이동 실험", title_basis: "table",
    extraction_status: "bounded", overview: "", method: "", timing: "", score: "", weight: "",
    standards: ["[9과03-01]"], has_rubric: true, source_available: true,
    curriculum: "2022", subject: "과학", school_name: "예시중학교", region: "서울", district: "강남구",
    category: "experiment", priority_score: 0, priority_signals: [], grade: 1, semester: 2,
    units: [axis("03", "열", "standard_code", "[9과03-01]")],
    activity: {
      primary: axis("experiment", "실험평가"),
      secondary: [axis("measurement", "계산·측정"), axis("analysis", "자료 분석"), axis("writing", "세 번째 보조")],
      abstain_reason: null, notice: "자동 분류(참고)",
    },
  };
}

/** What the list API sends when neither a unit nor an activity was found (612 public cards). */
function unclassifiedItem(item_id = "item-empty"): ScienceReferenceItem {
  return {
    ...referenceItem(item_id), title: "진로 탐색 보고서", standards: [], category: "", units: [],
    activity: { primary: null, secondary: [], abstain_reason: "insufficient_evidence", notice: "자동 분류(참고)" },
  };
}

function response(overrides: Partial<ScienceReferenceResponse> = {}): ScienceReferenceResponse {
  return {
    profile: "science", activity_policy: "all_reference", classification_notice: "자동 분류 결과는 원문과 함께 확인하세요.",
    filters: { unit: null, standard: null, activity: null, grade: null, region: null, district: null, q: null, topic: null, common: null },
    total: 7, total_items: 7, total_cases: 3, common_items: 0, activity_total: 7, limit: 30, offset: 0, category: "",
    items: [referenceItem()],
    axes: {
      units: Array.from({ length: 23 }, (_, index) => ({ value: String(index + 1).padStart(2, "0"), label: index === 2 ? "열" : `단원 ${index + 1}`, item_count: index === 0 ? 0 : 2, case_count: 1 })),
      activities: ACTIVITY_IDS.map((value, index) => ({ value, label: index === 1 ? "실험평가" : `활동 ${index}`, item_count: 2, case_count: 1, tab: true })),
      grades: [{ value: 1, item_count: 7, case_count: 3 }],
      standards: [{ value: "[9과03-01]", item_count: 0, case_count: 0 }],
      topics: [],
    },
    facets: { regions: [{ value: "서울", count: 3 }], districts: [{ value: "강남구", count: 3 }], action_tags: [] },
    subjects: [], interpretation: "조건에 맞은 항목입니다.", ...overrides,
  };
}

let payload: ScienceReferenceResponse;
let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  payload = response();
  navigation.query = "";
  window.localStorage.clear();
  navigation.replace.mockClear();
  fetchMock = vi.fn(async () => ({ ok: true, json: async () => payload }));
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("과학 수행평가 참고", () => {
  it("단원 23개와 활동 전체+10개, 항목·사례 수를 따로 표시한다", async () => {
    render(<ReferenceExplorer />);
    await screen.findByRole("article");
    const units = within(screen.getByRole("combobox", { name: "단원" }));
    expect(units.getAllByRole("option")).toHaveLength(24);
    expect(units.getAllByRole("group").map((group) => group.getAttribute("label"))).toEqual(["1학년 단원", "2학년 단원", "3학년 단원"]);
    expect(screen.getAllByRole("tab")).toHaveLength(11);
    expect(screen.getByRole("tab", { name: "전체 · 7" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getAllByText("자동 분류(참고)")).toHaveLength(2);
    expect(screen.getByLabelText("검색 결과 수")).toHaveTextContent("항목 7 · 사례 3");
    expect(screen.queryByRole("combobox", { name: "과학 과목" })).not.toBeInTheDocument();
  });

  it("정책에 따라 tab:false인 활동을 탭에서 뺀다", async () => {
    payload.activity_policy = "high_accuracy_only";
    payload.axes.activities[9].tab = false;
    render(<ReferenceExplorer />);
    await screen.findByRole("article");
    expect(screen.getAllByRole("tab")).toHaveLength(10);
    expect(screen.queryByRole("tab", { name: /활동 9/ })).not.toBeInTheDocument();
  });

  it("보조는 2개만 표시하고 주활동·단원 근거와 사람 번호 위치를 보인다", async () => {
    render(<ReferenceExplorer />);
    const card = within(await screen.findByRole("article"));
    expect(card.getByText(/주: 실험평가 · 보조: 계산·측정, 자료 분석/)).toBeInTheDocument();
    expect(card.queryByText(/세 번째 보조/)).not.toBeInTheDocument();
    expect(card.getByText(/평가방법 칸: ☑실험·실습 · 표 3 · 2행/)).toHaveTextContent("성취기준 [9과03-01] · 표 3 · 2행");
    expect(card.getByRole("link", { name: "원문 표 보기 →" })).toHaveAttribute("href", "/cases/case-1?item=item-1");
    expect(card.getByText(/예시중학교 · 1학년 · 2학기 · 서울 강남구/)).toBeInTheDocument();
  });

  it("기권과 항목 범위 위치를 표시하고 근거 문자열을 80자로 제한한다", () => {
    const item = referenceItem();
    item.activity.primary = null;
    item.activity.abstain_reason = "insufficient_evidence";
    item.units = [axis("03", "열", "area_name", "가".repeat(90))];
    item.units[0].locator = { fallback: "item" };
    render(<ReferenceCard item={item} compared={false} compareFull={false} onToggleCompare={() => {}} />);
    expect(screen.getByText(/활동 미분류\(근거 부족\)/)).toBeInTheDocument();
    expect(screen.getByText(/평가영역 칸:/)).toHaveTextContent(`평가영역 칸: ${"가".repeat(80)}… · 항목 범위`);
    expect(screen.queryByText(/가{81}/)).not.toBeInTheDocument();
  });

  it("단원과 활동이 모두 빈 카드가 섞여도 목록을 끝까지 보이고 비교함에 담는다", async () => {
    const emptyId = "e".repeat(28);
    payload = response({ items: [referenceItem("item-1"), unclassifiedItem(emptyId), referenceItem("item-3")] });
    render(<ReferenceExplorer />);
    const cards = await screen.findAllByRole("article");
    expect(cards).toHaveLength(3);
    const card = within(cards[1]);
    expect(card.getByRole("heading", { name: "진로 탐색 보고서" })).toBeInTheDocument();
    expect(card.getByText("활동 미분류(근거 부족)")).toBeInTheDocument();
    expect(card.getByText("근거 위치: 위치 미확정")).toBeInTheDocument();
    expect(card.getByText("자동 분류(참고)")).toBeInTheDocument();
    expect(card.getByRole("link", { name: "원문 표 보기 →" })).toHaveAttribute("href", `/cases/case-1?item=${emptyId}`);
    fireEvent.click(card.getByRole("button", { name: "비교함에 담기" }));
    expect(card.getByRole("button", { name: "비교함에서 빼기" })).toBeInTheDocument();
  });

  it("빈 조합을 0건으로 표시하고 조건을 해제한다", async () => {
    navigation.query = "unit=03&grade=1";
    payload = response({ total: 0, total_items: 0, total_cases: 0, items: [] });
    render(<ReferenceExplorer />);
    expect(await screen.findByText("이 조합의 사례는 0건입니다.")).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button", { name: "조건 해제" })[1]);
    await waitFor(() => expect(navigation.replace).toHaveBeenLastCalledWith("/references", { scroll: false }));
  });

  it("학년·단원·성취기준을 드롭다운으로 고르고 성취기준 문구를 보여 준다", async () => {
    render(<ReferenceExplorer />);
    await screen.findByRole("article");
    const unit = screen.getByRole("combobox", { name: "단원" });
    const standard = screen.getByRole("combobox", { name: "성취기준" });
    expect(standard).toBeDisabled();
    expect(within(unit).getByRole("group", { name: "1학년 단원" })).toBeInTheDocument();
    expect(within(unit).getByRole("option", { name: "01 단원 1 · 0" })).toBeEnabled();

    fireEvent.change(unit, { target: { value: "03" } });
    await waitFor(() => expect(standard).toBeEnabled());
    expect(within(standard).getByRole("option", { name: /\[9과03-01\] 온도와 열평형 과정을/ })).toBeInTheDocument();
    fireEvent.change(standard, { target: { value: "[9과03-01]" } });
    await waitFor(() => expect(decodeURIComponent(navigation.replace.mock.lastCall![0])).toContain("standard=[9과03-01]"));
    expect(document.querySelector(".referenceStandardText")).toHaveTextContent("[9과03-01] 온도와 열평형 과정을 물질을 구성하는 입자들의 배치나 움직임 등으로 설명하기");

    fireEvent.change(unit, { target: { value: "" } });
    await waitFor(() => expect(navigation.replace).toHaveBeenLastCalledWith("/references", { scroll: false }));
    expect(standard).toBeDisabled();
  });

  it("다른 학년을 고르면 그 학년 단원이 아닌 단원 선택을 지운다", async () => {
    navigation.query = "unit=03&grade=1";
    render(<ReferenceExplorer />);
    await screen.findByRole("article");
    const unit = screen.getByRole("combobox", { name: "단원" });
    fireEvent.change(screen.getByRole("combobox", { name: "학년" }), { target: { value: "2" } });
    await waitFor(() => expect(navigation.replace).toHaveBeenLastCalledWith("/references?grade=2", { scroll: false }));
    expect(unit).toHaveValue("");
    const groups = within(unit).getAllByRole("group").map((group) => group.getAttribute("label"));
    expect(groups[0]).toBe("2학년 단원");
  });

  it("모든 필터를 URL과 요청에 동기화하고 offset 페이지를 이어 붙인다", async () => {
    navigation.query = "unit=03&standard=%5B9과03-01%5D&activity=experiment&grade=2&region=서울&district=강남구";
    payload.total_items = 2;
    render(<ReferenceExplorer />);
    await screen.findByRole("article");
    const requested = new URL(fetchMock.mock.calls[0][0], "http://localhost");
    expect(Object.fromEntries(requested.searchParams)).toMatchObject({ unit: "03", standard: "[9과03-01]", activity: "experiment", grade: "2", region: "서울", district: "강남구", limit: "30", offset: "0" });
    payload = response({ total_items: 2, items: [referenceItem("item-2")], offset: 1 });
    fireEvent.click(screen.getByRole("button", { name: "더 보기" }));
    await waitFor(() => expect(screen.getAllByRole("article")).toHaveLength(2));
    expect(fetchMock.mock.lastCall![0]).toContain("offset=1");
    expect(screen.queryByRole("button", { name: "더 보기" })).not.toBeInTheDocument();
    fireEvent.change(screen.getByRole("combobox", { name: "시·도" }), { target: { value: "" } });
    await waitFor(() => expect(fetchMock.mock.lastCall![0]).not.toContain("district="));
    expect(fetchMock.mock.lastCall![0]).toContain("offset=0");
  });

  it("잘못된 URL 값을 비우며 성취기준의 단원·번호 범위를 확인한다", async () => {
    navigation.query = "unit=24&standard=%5B9과03-99%5D&activity=bad&grade=3&region=bad&district=bad";
    render(<ReferenceExplorer />);
    await screen.findByRole("article");
    expect(fetchMock.mock.calls[0][0]).toBe("/api/v1/references?limit=30&offset=0");
    expect(readReferenceFilters(new URLSearchParams("unit=02&standard=[9과03-01]"))).toMatchObject({ unit: "02", standard: "" });
    expect(readReferenceFilters(new URLSearchParams("standard=[9과23-02]"))).toMatchObject({ standard: "[9과23-02]" });
  });

  it("행정구역 개편으로 생긴 시·도 이름도 URL에서 읽고 한글이 아닌 값은 비운다", () => {
    expect(readReferenceFilters(new URLSearchParams("region=전남광주통합특별시&district=광산구")))
      .toMatchObject({ region: "전남광주통합특별시", district: "광산구" });
    expect(readReferenceFilters(new URLSearchParams("region=서울&district=강남구")))
      .toMatchObject({ region: "서울", district: "강남구" });
    for (const region of ["bad", "<script>", "서", "가".repeat(13), "서울 특별시"]) {
      expect(readReferenceFilters(new URLSearchParams({ region, district: "광산구" })))
        .toMatchObject({ region: "", district: "" });
    }
  });

  function lastRequest() {
    return Object.fromEntries(new URL(fetchMock.mock.lastCall![0], "http://localhost").searchParams);
  }
  function unitResponse(overrides: Partial<ScienceReferenceResponse> = {}) {
    const base = response({ common_items: 512, ...overrides });
    base.axes.topics = [
      { value: "03-2", label: "열의 이동", item_count: 632, case_count: 400 },
      { value: "03-3", label: "비열", item_count: 620, case_count: 390 },
    ];
    return base;
  }

  it("검색은 제출할 때만 요청하고, 결과로 화면을 옮기고, 지우면 전체로 돌아간다", async () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    navigation.query = "unit=03";
    payload = unitResponse();
    render(<ReferenceExplorer />);
    await screen.findByRole("article");
    const requests = fetchMock.mock.calls.length;
    const box = screen.getByRole("searchbox", { name: "수행평가 제목·평가 개요 검색" });
    fireEvent.change(box, { target: { value: "  비열 " } });
    expect(fetchMock.mock.calls).toHaveLength(requests);
    expect(scrollIntoView).not.toHaveBeenCalled();
    fireEvent.submit(screen.getByRole("search"));
    expect(await screen.findByText(/‘비열’ 검색 결과 7건/)).toBeInTheDocument();
    // 검색으로 찾는 카드는 접지 않는다: "포트폴리오"를 찾으면 나와야 한다.
    expect(lastRequest()).toEqual({ q: "비열", unit: "03", limit: "30", offset: "0" });
    expect(screen.queryByRole("button", { name: /공통 과제/ })).not.toBeInTheDocument();
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(decodeURIComponent(navigation.replace.mock.lastCall![0])).toBe("/references?q=비열&unit=03");

    fireEvent.click(screen.getByRole("button", { name: "검색어 지우기" }));
    await waitFor(() => expect(lastRequest()).not.toHaveProperty("q"));
    expect(box).toHaveValue("");
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
  });

  it("단원을 고르면 소주제 버튼이 나오고, 단원을 바꾸면 고른 소주제가 풀린다", async () => {
    payload = unitResponse();
    render(<ReferenceExplorer />);
    await screen.findByRole("article");
    expect(screen.queryByRole("group", { name: "소주제로 좁히기" })).not.toBeInTheDocument();

    const unit = screen.getByRole("combobox", { name: "단원" });
    fireEvent.change(unit, { target: { value: "03" } });
    const topics = within(await screen.findByRole("group", { name: "소주제로 좁히기" }));
    expect(topics.getByRole("button", { name: "소주제 전체" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(topics.getByRole("button", { name: "비열 · 620" }));
    await waitFor(() => expect(lastRequest()).toEqual({ unit: "03", topic: "03-3", limit: "30", offset: "0" }));
    expect(topics.getByRole("button", { name: "비열 · 620" })).toHaveAttribute("aria-pressed", "true");
    expect(topics.getByRole("button", { name: "소주제 전체" })).toHaveAttribute("aria-pressed", "false");

    fireEvent.change(unit, { target: { value: "04" } });
    await waitFor(() => expect(lastRequest()).toEqual({ unit: "04", common: "exclude", limit: "30", offset: "0" }));
  });

  it("단원 목록에서 공통 과제를 접고, 그것만 펼쳐 보고, 다시 접는다", async () => {
    navigation.query = "unit=03";
    payload = unitResponse();
    render(<ReferenceExplorer />);
    const fold = await screen.findByRole("button", { name: /공통 과제 512건 접어 둠/ });
    expect(fold).toHaveAttribute("aria-expanded", "false");
    expect(lastRequest()).toMatchObject({ unit: "03", common: "exclude" });
    expect(navigation.replace.mock.lastCall![0]).toBe("/references?unit=03");

    fireEvent.click(fold);
    expect(await screen.findByRole("button", { name: /공통 과제 512건만 보는 중/ })).toHaveAttribute("aria-expanded", "true");
    expect(lastRequest()).toMatchObject({ common: "only" });
    expect(navigation.replace.mock.lastCall![0]).toBe("/references?unit=03&common=only");

    // 펼친 채로 0건이 되어도 다시 접는 버튼은 남아야 한다.
    payload = unitResponse({ common_items: 0, total_items: 0, total_cases: 0, items: [] });
    fireEvent.change(screen.getByRole("combobox", { name: "성취기준" }), { target: { value: "[9과03-01]" } });
    await screen.findByText("이 조합의 사례는 0건입니다.");
    fireEvent.click(screen.getByRole("button", { name: /다시 접기/ }));
    await waitFor(() => expect(lastRequest()).toMatchObject({ common: "exclude" }));
  });

  it("검색어·소주제·공통 과제를 URL에서 읽고 맞지 않는 값은 비운다", () => {
    const read = (query: string) => readReferenceFilters(new URLSearchParams(query));
    expect(read("unit=03&topic=03-3")).toMatchObject({ topic: "03-3", common: "" });
    for (const query of ["topic=03-3", "unit=04&topic=03-3", "unit=03&topic=03-33"]) expect(read(query)).toMatchObject({ topic: "" });
    expect(read("unit=03&common=only")).toMatchObject({ common: "only" });
    for (const query of ["common=only", "unit=03&common=exclude", "unit=03&common=only&q=비열", "unit=03&common=only&topic=03-3"]) expect(read(query)).toMatchObject({ common: "" });
    expect(read(`q=${"가".repeat(120)}`).q).toHaveLength(100);
  });

  it("활동을 골라도 전체 탭은 활동을 고르기 전의 수를 보여 준다", async () => {
    navigation.query = "activity=experiment";
    payload = response({ total: 2, total_items: 2, activity_total: 7 });
    render(<ReferenceExplorer />);
    await screen.findByRole("article");
    expect(screen.getByRole("tab", { name: "전체 · 7" })).toHaveAttribute("aria-selected", "false");
    expect(screen.getByLabelText("검색 결과 수")).toHaveTextContent("항목 2");
  });

  it("카드에 반영비율·만점·시기·방법·채점표를 단위와 함께 보이고 빈 값은 뺀다", async () => {
    payload.items = [{ ...referenceItem(), weight: "20.0", score: "100.0", timing: "4월 1주", method: "서술·논술" }];
    const { container } = render(<ReferenceExplorer />);
    await screen.findByRole("article");
    const facts = () => Array.from(container.querySelectorAll(".referenceFacts > div")).map((row) => row.textContent);
    expect(facts()).toEqual(["반영비율20%", "만점100점", "시기4월 1주", "방법서술·논술", "채점표있음"]);
    cleanup();
    payload.items = [{ ...referenceItem(), has_rubric: false, weight: "미산출" }];
    const next = render(<ReferenceExplorer />);
    await screen.findByRole("article");
    expect(Array.from(next.container.querySelectorAll(".referenceFacts > div")).map((row) => row.textContent)).toEqual(["반영비율미산출"]);
  });

  it("목록에서 비교함에 담고 빼며, 네 개가 차면 더 담지 못하게 한다", async () => {
    const ids = ["a", "b", "c", "d", "e"].map((letter) => letter.repeat(28));
    window.localStorage.setItem("math-assessment-compare-v1", JSON.stringify(ids.slice(0, 3)));
    payload.items = ids.map((id) => referenceItem(id));
    render(<ReferenceExplorer />);
    const cards = await screen.findAllByRole("article");
    const button = (index: number) => within(cards[index]).getByRole("button");
    expect(button(0)).toHaveTextContent("비교함에서 빼기");
    fireEvent.click(button(3));
    expect(JSON.parse(window.localStorage.getItem("math-assessment-compare-v1")!)).toEqual(ids.slice(0, 4));
    expect(screen.getByText(/가득 찼습니다/)).toHaveTextContent("비교함 4 / 4");
    expect(button(4)).toBeDisabled();
    fireEvent.click(button(0));
    expect(button(4)).toBeEnabled();
    expect(screen.getByRole("link", { name: "비교하기 →" })).toHaveAttribute("href", "/compare");
  });

  it("지역 칸은 접어 두고, 지역이 정해진 주소로 들어오면 펼친다", async () => {
    const { container } = render(<ReferenceExplorer />);
    await screen.findByRole("article");
    const panel = () => container.querySelector(".referenceFilterPanel details")!;
    expect(panel()).not.toHaveAttribute("open");
    expect(panel().querySelector("summary")).toHaveTextContent("지역 좁히기전국");
    cleanup();
    navigation.query = "region=서울&district=강남구";
    const next = render(<ReferenceExplorer />);
    await screen.findByRole("article");
    expect(next.container.querySelector(".referenceFilterPanel details")).toHaveAttribute("open");
    expect(next.container.querySelector(".referenceFilterPanel summary")).toHaveTextContent("서울 강남구");
  });

  it("더 보기 오류 후 재시도에서도 중복 없이 이어 붙인다", async () => {
    payload.total_items = 2;
    render(<ReferenceExplorer />);
    await screen.findByRole("article");
    fetchMock.mockRejectedValueOnce(new Error("연결 오류"));
    fireEvent.click(screen.getByRole("button", { name: "더 보기" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("연결 오류");
    payload = response({ total_items: 2, items: [referenceItem("item-2")], offset: 1 });
    fireEvent.click(screen.getByRole("button", { name: "다시 시도" }));
    await waitFor(() => expect(screen.getAllByRole("article")).toHaveLength(2));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});

it("전체 라이브러리에서 과목 대신 학년을 cases API와 URL로 보내고 교육과정 필터는 두지 않는다", async () => {
  navigation.query = "grade=1&curriculum=2015";
  fetchMock.mockImplementation(async (url: string) => ({ ok: true, json: async () => url.includes("facets?") ? payload.facets : { items: [], total: 0, limit: 20, offset: 0, caution: "" } }));
  render(<CasesExplorer />);
  await screen.findByText("조건에 맞는 사례가 없습니다.");
  expect(screen.queryByRole("combobox", { name: "과학 과목" })).not.toBeInTheDocument();
  expect(screen.queryByRole("combobox", { name: "교육과정" })).not.toBeInTheDocument();
  expect(fetchMock.mock.calls.some(([url]) => url.includes("curriculum="))).toBe(false);
  fireEvent.change(screen.getByRole("combobox", { name: "학년" }), { target: { value: "2" } });
  await waitFor(() => expect(fetchMock.mock.calls.some(([url]) => url.startsWith("/api/v1/cases?") && url.includes("grade=2"))).toBe(true));
  expect(navigation.replace.mock.lastCall![0]).toContain("grade=2");
  expect(fetchMock.mock.calls.some(([url]) => url.includes("subject=") || url.endsWith("/subjects"))).toBe(false);
});

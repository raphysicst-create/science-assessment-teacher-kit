// The basket must survive anything but the teacher's own removal. Run: npm run test:web.
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import AssessmentCompare from "../app/compare/AssessmentCompare";
import { loadCompareItems, saveCompareItems } from "../app/lib/compare-store";

const IDS = ["0", "1", "2"].map((digit) => digit.repeat(28));

function detail(itemId: string) {
  return {
    item_id: itemId, order: 1, title: `과제 ${itemId[0]}`, title_raw: `과제 ${itemId[0]}`, title_basis: "table",
    extraction_status: "bounded", overview: "", method: "실험", timing: "", score: "", weight: "20%", standards: [],
    has_rubric: true, source_available: true, case_id: "c".repeat(24), curriculum: "2022", subject: "과학",
    school_name: "가상중학교", region: "서울특별시", district: "", source_name: "", source_url: "",
    source_html: "<p>원문</p>", rubric_html: "",
  };
}

function respond(answers: Record<string, number | "offline">) {
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    const itemId = url.split("/").pop() ?? "";
    const answer = answers[itemId] ?? 200;
    if (answer === "offline") throw new TypeError("Failed to fetch");
    return answer === 200
      ? { ok: true, status: 200, json: async () => detail(itemId) }
      : { ok: false, status: answer, json: async () => ({ detail: answer === 429 ? "요청이 너무 많습니다." : "없습니다." }) };
  }));
}

beforeEach(() => saveCompareItems(localStorage, IDS));
afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe("비교함 화면", () => {
  it("불러오기에 실패해도 담은 항목을 지우지 않고 이유를 알려 준다", async () => {
    respond({ [IDS[0]]: 429, [IDS[1]]: "offline" });
    render(<AssessmentCompare />);

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("2개 항목을 불러오지 못했습니다. 비교함에는 그대로 담겨 있습니다.");
    expect(alert.textContent).toContain("요청이 너무 많습니다.");
    expect(alert.textContent).toContain("2번째로 담은 항목: 연결이 끊겨 불러오지 못했습니다.");
    expect(screen.getByRole("columnheader", { name: /과제 2/ })).not.toBeNull();
    expect(loadCompareItems(localStorage)).toEqual(IDS);
  });

  it("불러오는 중에 화면을 떠나도 비교함이 그대로다", async () => {
    let abort: (() => void) | undefined;
    vi.stubGlobal("fetch", vi.fn((_url: string, init: RequestInit) => new Promise((_resolve, reject) => {
      init.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
      abort = () => undefined;
    })));
    const { unmount } = render(<AssessmentCompare />);
    await waitFor(() => expect(abort).toBeDefined());
    unmount();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(loadCompareItems(localStorage)).toEqual(IDS);
  });

  it("다시 불러오기로 되살린다", async () => {
    respond({ [IDS[0]]: "offline", [IDS[1]]: "offline", [IDS[2]]: "offline" });
    render(<AssessmentCompare />);
    await screen.findByRole("alert");
    expect(screen.queryByText("비교함이 비어 있습니다.")).toBeNull();

    respond({});
    fireEvent.click(screen.getByRole("button", { name: "다시 불러오기" }));
    expect(await screen.findByRole("columnheader", { name: /과제 0/ })).not.toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("선생님이 뺄 때만 비교함에서 사라진다", async () => {
    respond({ [IDS[1]]: 404 });
    render(<AssessmentCompare />);

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("지금은 공개되지 않는 항목입니다.");
    fireEvent.click(within(alert).getByRole("button", { name: "비교함에서 빼기" }));
    expect(loadCompareItems(localStorage)).toEqual([IDS[0], IDS[2]]);

    fireEvent.click(within(screen.getByRole("columnheader", { name: /과제 0/ })).getByRole("button", { name: "빼기" }));
    expect(loadCompareItems(localStorage)).toEqual([IDS[2]]);
  });
});

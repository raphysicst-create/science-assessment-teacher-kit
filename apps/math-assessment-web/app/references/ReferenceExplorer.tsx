"use client";

// Science unit/activity/word search with URL filters and pagination. Verify: npm run test:web && npm run lint:web.
import Link from "../SiteLink";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { apiParameters, fetchCatalog, type ScienceReferenceResponse } from "../lib/catalog-api";
import { loadCompareItems, MAX_COMPARE_ITEMS, toggleCompareItem } from "../lib/compare-store";
import ReferenceCard from "./ReferenceCard";
import { canFoldCommon, QUERY_MAX_LENGTH, readReferenceFilters, type ReferenceFilters } from "./reference-filters";
import { SCIENCE_STANDARD_TEXT, UNIT_GRADE_GROUPS, unitGrade } from "../lib/science-standards";

const PAGE_SIZE = 30;
const EMPTY_FILTERS: ReferenceFilters = { q: "", unit: "", standard: "", topic: "", activity: "", grade: "", region: "", district: "", common: "" };

export default function ReferenceExplorer() {
  const parameters = useSearchParams();
  const router = useRouter();
  const [filters, setFilters] = useState(() => readReferenceFilters(parameters));
  const [queryInput, setQueryInput] = useState(filters.q);
  const [offset, setOffset] = useState(0);
  const [data, setData] = useState<ScienceReferenceResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  // The basket only shows after the first response, so stored items never meet server HTML.
  const [compareItems, setCompareItems] = useState(() => typeof window === "undefined" ? [] : loadCompareItems(window.localStorage));
  const [startedWithRegion] = useState(Boolean(filters.region));
  const results = useRef<HTMLDivElement>(null);
  const showResults = useRef(false);
  const foldCommon = canFoldCommon(filters);

  useEffect(() => {
    const controller = new AbortController();
    fetchCatalog<ScienceReferenceResponse>(`references?${apiParameters({ ...filters, common: foldCommon ? filters.common || "exclude" : "", limit: PAGE_SIZE, offset })}`, controller.signal)
      .then((payload) => {
        if (controller.signal.aborted) return;
        setData((previous) => ({ ...payload, items: offset ? [...(previous?.items ?? []), ...payload.items] : payload.items }));
      })
      .catch((reason: Error) => { if (!controller.signal.aborted) setError(reason.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [filters, foldCommon, offset, retry]);

  // The cards start far below the search box on a phone, so a finished search moves down to them.
  useEffect(() => {
    if (loading || !showResults.current) return;
    showResults.current = false;
    results.current?.scrollIntoView();
  }, [loading]);

  useEffect(() => {
    const query = apiParameters(filters);
    router.replace(query ? `/references?${query}` : "/references", { scroll: false });
  }, [filters, router]);

  function changeFilters(values: Partial<ReferenceFilters>) {
    setLoading(true);
    setError("");
    setOffset(0);
    setFilters((previous) => ({ ...previous, ...values }));
  }

  function clearFilters() { setQueryInput(""); changeFilters(EMPTY_FILTERS); }
  function clearQuery() { setQueryInput(""); changeFilters({ q: "" }); }
  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    showResults.current = Boolean(queryInput.trim());
    changeFilters({ q: queryInput.trim(), common: "" });
  }
  // A unit from another grade's group would show only stray cards, so drop it.
  function changeGrade(grade: string) {
    const keepUnit = !grade || !filters.unit || unitGrade(filters.unit) === grade;
    changeFilters(keepUnit ? { grade } : { grade, unit: "", standard: "", topic: "", common: "" });
  }

  const units = data?.axes.units ?? [];
  const unitGroups = UNIT_GRADE_GROUPS
    .map((group) => ({ ...group, units: units.filter((item) => unitGrade(item.value) === group.grade) }))
    .sort((left, right) => Number(right.grade === filters.grade) - Number(left.grade === filters.grade));
  const unitStandards = (data?.axes.standards ?? []).filter((item) => item.value.slice(3, 5) === filters.unit);
  const topics = filters.unit ? (data?.axes.topics ?? []).filter((item) => item.value.startsWith(filters.unit)) : [];
  const commonCount = (data?.common_items ?? 0).toLocaleString();
  function loadMore() { setLoading(true); setError(""); setOffset(data?.items.length ?? 0); }

  return <main id="main-content" className="catalogPage referencePage scienceReferences">
    <header className="pageHeaderCompact">
      <div><p className="breadcrumb"><Link href="/">홈</Link><span>/</span>단원·활동별 사례</p><h1>단원·활동으로 찾는 과학 수행평가</h1>
        <p>단원과 활동을 고르거나 낱말로 검색하세요.</p>
      </div>
      <p aria-label="검색 결과 수">항목 {(data?.total_items ?? 0).toLocaleString()} · 사례 {(data?.total_cases ?? 0).toLocaleString()}</p>
    </header>

    <form className="caseSearch referenceSearch" onSubmit={submitSearch} role="search">
      <label htmlFor="reference-query">수행평가 제목·평가 개요 검색</label>
      <div><input id="reference-query" type="search" enterKeyHint="search" maxLength={QUERY_MAX_LENGTH} value={queryInput} onChange={(event) => setQueryInput(event.target.value)} placeholder="예: 비열, 상태 변화, 포트폴리오" /><button type="submit">검색</button></div>
    </form>

    <section className="caseFilterPanel referenceFilterPanel" aria-label="과학 수행평가 필터">
      <details open={startedWithRegion}>
        <summary><h2>지역 좁히기</h2><span>{[filters.region, filters.district].filter(Boolean).join(" ") || "전국"}</span></summary>
        <div className="filterControls">
          <label><span>시·도</span><select value={filters.region} onChange={(event) => changeFilters({ region: event.target.value, district: "" })}><option value="">전국</option>{data?.facets.regions.map((item) => <option key={item.value} value={item.value}>{item.value} · {item.count}</option>)}</select></label>
          <label><span>시·군·구</span><select value={filters.district} disabled={!filters.region} onChange={(event) => changeFilters({ district: event.target.value })}><option value="">{filters.region ? "전체 시·군·구" : "시·도를 먼저 선택"}</option>{filters.region ? data?.facets.districts.map((item) => <option key={item.value} value={item.value}>{item.value} · {item.count}</option>) : null}</select></label>
        </div>
      </details>
      <button type="button" onClick={clearFilters}>조건 해제</button>
    </section>

    <section className="curatedSection" aria-labelledby="reference-units">
      <h2 id="reference-units">학년·단원 선택</h2>
      <div className="filterControls referenceUnitSelects">
        <label><span>학년</span><select value={filters.grade} onChange={(event) => changeGrade(event.target.value)}><option value="">전체 학년</option><option value="1">1학년</option><option value="2">2학년</option></select></label>
        <label><span>단원</span><select value={filters.unit} onChange={(event) => changeFilters({ unit: event.target.value, standard: "", topic: "", common: "" })}>
          <option value="">전체 단원</option>
          {unitGroups.map((group) => <optgroup key={group.grade} label={group.label}>
            {group.units.map((item) => <option key={item.value} value={item.value}>{item.value} {item.label} · {item.item_count.toLocaleString()}</option>)}
          </optgroup>)}
        </select></label>
        <label><span>성취기준</span><select value={filters.standard} disabled={!filters.unit} onChange={(event) => changeFilters({ standard: event.target.value })}>
          <option value="">{filters.unit ? "단원 전체 성취기준" : "단원을 먼저 선택"}</option>
          {unitStandards.map((item) => <option key={item.value} value={item.value}>{item.value} {SCIENCE_STANDARD_TEXT[item.value] ?? ""} · {item.item_count.toLocaleString()}</option>)}
        </select></label>
      </div>
      {filters.standard ? <p className="referenceStandardText"><strong>{filters.standard}</strong> {SCIENCE_STANDARD_TEXT[filters.standard] ?? ""}</p> : null}
    </section>

    <section className="curatedSection referenceCuratedSection" aria-labelledby="reference-activities">
      <h2 id="reference-activities">활동 선택</h2>
      <p className="referenceClassification"><span className="basisLabel">자동 분류(참고)</span> {data?.classification_notice}</p>
      <div className="categoryTabs" role="tablist" aria-label="과학 활동">
        <button type="button" role="tab" aria-selected={!filters.activity} className={!filters.activity ? "selected" : ""} onClick={() => changeFilters({ activity: "" })}>전체 · {(data?.activity_total ?? 0).toLocaleString()}</button>
        {data?.axes.activities.filter((item) => item.tab).map((item) => <button type="button" role="tab" aria-selected={filters.activity === item.value} className={filters.activity === item.value ? "selected" : ""} key={item.value} onClick={() => changeFilters({ activity: item.value })}>{item.label} · {item.item_count.toLocaleString()}</button>)}
      </div>
      {topics.length ? <div className="referenceTopics">
        <h3 id="reference-topics">소주제로 좁히기</h3>
        <div className="referenceUnitChips" role="group" aria-labelledby="reference-topics">
          <button type="button" aria-pressed={!filters.topic && !filters.common} className={!filters.topic && !filters.common ? "selected" : ""} onClick={() => changeFilters({ topic: "", common: "" })}>소주제 전체</button>
          {topics.map((item) => <button type="button" key={item.value} aria-pressed={filters.topic === item.value} className={filters.topic === item.value ? "selected" : item.item_count ? "" : "zeroCount"} onClick={() => changeFilters({ topic: item.value, common: "" })}>{item.label} · {item.item_count.toLocaleString()}</button>)}
        </div>
        <p className="referenceClassification"><span className="basisLabel">자동 분류(참고)</span> 빠진 사례는 검색으로 찾으세요.</p>
      </div> : null}
      <div ref={results} className="referenceResults">
        {!loading && !error && filters.q ? <p className="referenceNotice" role="status">‘{filters.q}’ 검색 결과 {(data?.total_items ?? 0).toLocaleString()}건 <button type="button" onClick={clearQuery}>검색어 지우기</button></p> : null}
        {!loading && !error && foldCommon && (data?.common_items || filters.common) ? <button type="button" className="referenceFold" aria-expanded={Boolean(filters.common)} onClick={() => changeFilters({ common: filters.common ? "" : "only" })}>
          {filters.common ? `공통 과제 ${commonCount}건만 보는 중 · 다시 접기` : `포트폴리오 같은 공통 과제 ${commonCount}건 접어 둠 · 보기`}
        </button> : null}
        {loading ? <div className="compactLoading" role="status">사례를 불러오고 있습니다.</div> : null}
        {error ? <div className="errorPanel" role="alert"><strong>자료를 불러오지 못했습니다.</strong><p>{error}</p><button type="button" onClick={() => { setLoading(true); setError(""); setRetry((value) => value + 1); }}>다시 시도</button></div> : null}
        {data && (!loading || offset > 0) && (!error || offset > 0) ? <div className="scienceReferenceCards">{data.items.map((item) => <ReferenceCard key={item.item_id} item={item} compared={compareItems.includes(item.item_id)} compareFull={compareItems.length >= MAX_COMPARE_ITEMS} onToggleCompare={(itemId) => setCompareItems(toggleCompareItem(window.localStorage, itemId))} />)}</div> : null}
        {!loading && !error && data?.total_items === 0 ? <div className="compactEmpty"><p>이 조합의 사례는 0건입니다.</p><button type="button" onClick={clearFilters}>조건 해제</button></div> : null}
        {!error && data && data.total_items > data.items.length ? <div className="pagination"><button type="button" disabled={loading} onClick={loadMore}>더 보기</button></div> : null}
        {data && compareItems.length ? <p className="referenceBasket" role="status"><span>비교함 <strong>{compareItems.length}</strong> / {MAX_COMPARE_ITEMS}{compareItems.length >= MAX_COMPARE_ITEMS ? " · 가득 찼습니다" : ""}</span><Link href="/compare">비교하기 →</Link></p> : null}
      </div>
      {data?.interpretation ? <p className="rankingBoundary">{data.interpretation}</p> : null}
    </section>
  </main>;
}

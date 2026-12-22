"use client";

import Link from "../SiteLink";
import MathText from "../MathText";
import SourceDocumentHtml from "../SourceDocumentHtml";
import { useEffect, useState } from "react";

import {
  type AssessmentItemDetail,
  CatalogError,
  fetchCatalog,
  withUnit,
} from "../lib/catalog-api";
import {
  loadCompareItems,
  saveCompareItems,
} from "../lib/compare-store";

const COMPARISON_ROWS: Array<[string, (item: AssessmentItemDetail) => string]> = [
  ["학교·지역", (item) => `${item.school_name}${item.region ? ` · ${item.region}` : ""}`],
  ["교육과정·과목", (item) => `${item.curriculum} 개정 · ${item.subject}`],
  ["수행평가명", (item) => item.title_raw],
  ["평가 개요", (item) => item.overview],
  ["평가 방법", (item) => item.method],
  ["시기", (item) => item.timing],
  ["만점", (item) => withUnit(item.score, "점")],
  ["반영비율", (item) => withUnit(item.weight, "%")],
  ["성취기준", (item) => item.standards.join(", ")],
  ["채점 기준", (item) => item.has_rubric ? "원문 채점표 있음" : "별도 채점표 미탐지"],
];

type FailedItem = { itemId: string; order: number; message: string };

export default function AssessmentCompare() {
  const [items, setItems] = useState<AssessmentItemDetail[]>([]);
  const [failed, setFailed] = useState<FailedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);

  // A failed request only says that this visit could not show the item. The basket
  // in localStorage changes when the teacher removes something, never from here.
  useEffect(() => {
    const ids = loadCompareItems(window.localStorage);
    const controller = new AbortController();
    Promise.allSettled(ids.map((id) => fetchCatalog<AssessmentItemDetail>(`assessment-items/${id}`, controller.signal)))
      .then((results) => {
        if (controller.signal.aborted) return;
        const nextItems: AssessmentItemDetail[] = [];
        const nextFailed: FailedItem[] = [];
        results.forEach((result, index) => {
          if (result.status === "fulfilled" && result.value.source_available !== false) nextItems.push(result.value);
          else nextFailed.push({ itemId: ids[index], order: index + 1, message: failureMessage(result) });
        });
        setItems(nextItems);
        setFailed(nextFailed);
        setLoading(false);
      });
    return () => controller.abort();
  }, [attempt]);

  function removeItem(itemId: string) {
    saveCompareItems(window.localStorage, loadCompareItems(window.localStorage).filter((id) => id !== itemId));
    setItems((current) => current.filter((item) => item.item_id !== itemId));
    setFailed((current) => current.filter((item) => item.itemId !== itemId));
  }

  function retry() {
    setLoading(true);
    setFailed([]);
    setAttempt((current) => current + 1);
  }

  return (
    <main id="main-content" className="comparisonPage">
      <header className="pageHeaderCompact">
        <div><p className="breadcrumb"><Link href="/cases">수행평가 라이브러리</Link><span>/</span>비교함</p><h1>수행평가 원문 비교</h1></div>
        <p><strong>{items.length + failed.length}</strong><span>선택한 수행평가</span></p>
      </header>
      {loading ? <p className="routeLoading">비교할 원문을 불러오고 있습니다.</p> : null}
      {!loading && failed.length ? (
        <div className="errorPanel compareFailures" role="alert">
          <strong>{failed.length}개 항목을 불러오지 못했습니다. 비교함에는 그대로 담겨 있습니다.</strong>
          <ul>{failed.map((item) => <li key={item.itemId}><span>{item.order}번째로 담은 항목: {item.message}</span><button type="button" onClick={() => removeItem(item.itemId)}>비교함에서 빼기</button></li>)}</ul>
          <button type="button" onClick={retry}>다시 불러오기</button>
        </div>
      ) : null}
      {!loading && !items.length && !failed.length ? <div className="emptyPanel"><strong>비교함이 비어 있습니다.</strong><p>사례 상세에서 수행평가를 최대 4개까지 담아 주세요.</p><Link href="/cases">사례 찾기 →</Link></div> : null}
      {items.length ? (
        <>
          <div className="comparisonTableScroll">
            <table className="comparisonTable">
              <thead><tr><th>비교 항목</th>{items.map((item) => <th key={item.item_id}><strong>{item.title}</strong><button type="button" onClick={() => removeItem(item.item_id)}>빼기</button></th>)}</tr></thead>
              <tbody>{COMPARISON_ROWS.map(([label, read]) => <tr key={label}><th>{label}</th>{items.map((item) => { const value = read(item); return <td key={item.item_id}>{value ? <MathText text={value} /> : <span className="emptyValue">원문 값 미탐지</span>}</td>; })}</tr>)}</tbody>
            </table>
          </div>
          <section className="comparisonSources" aria-labelledby="comparison-source-title">
            <div className="sectionTopline"><div><span className="stepPill">원문</span><h2 id="comparison-source-title">채점표와 수행 내용 나란히 보기</h2></div></div>
            <div>{items.map((item) => <article key={item.item_id}><header><span>{item.region}</span><h3>{item.title}</h3><p>{item.school_name} · {item.subject}</p></header><SourceDocumentHtml html={item.source_html} /></article>)}</div>
          </section>
        </>
      ) : null}
    </main>
  );
}

function failureMessage(result: PromiseSettledResult<AssessmentItemDetail>) {
  const gone = result.status === "fulfilled" || (result.reason instanceof CatalogError && result.reason.status === 404);
  if (gone) return "지금은 공개되지 않는 항목입니다.";
  return result.reason instanceof CatalogError ? result.reason.message : "연결이 끊겨 불러오지 못했습니다.";
}

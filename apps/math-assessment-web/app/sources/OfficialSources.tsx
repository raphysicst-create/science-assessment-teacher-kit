"use client";

import { useEffect, useMemo, useState } from "react";

import {
  fetchCatalog,
  type OfficialSource,
  type OfficialSourceRegistry,
  type SourceLayer,
} from "../lib/catalog-api";

const STATUS_LABELS: Record<string, string> = {
  official_landing_page_verified: "공식 게시 확인",
  official_current_index_verified: "현재 공식 목록 확인",
  official_search_index_verified: "공식 검색 목록 확인",
  collection_and_integrity_verified: "수집·무결성 확인",
  collected_metadata: "학교알리미 공시 정보로 수집",
  needs_human_review: "담당자 확인 전",
};
const PAGE_SIZE = 12;

export default function OfficialSources() {
  const [registry, setRegistry] = useState<OfficialSourceRegistry | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    fetchCatalog<OfficialSourceRegistry>("sources", controller.signal)
      .then(setRegistry)
      .catch((reason: Error) => {
        if (!controller.signal.aborted) setError(reason.message);
      });
    return () => controller.abort();
  }, []);

  const sourcesByLayer = useMemo(() => {
    if (!registry) return new Map<number, OfficialSourceRegistry["sources"]>();
    const groups = new Map<number, OfficialSourceRegistry["sources"]>();
    for (const source of registry.sources) {
      groups.set(source.layer, [...(groups.get(source.layer) ?? []), source]);
    }
    return groups;
  }, [registry]);

  if (error) {
    return (
      <div className="sourceRegistryError" role="alert">
        <strong>공식 출처를 불러오지 못했습니다.</strong>
        <p>{error}</p>
      </div>
    );
  }
  if (!registry) {
    return <div className="sourceRegistryLoading" role="status">공식 출처 체계를 확인하고 있습니다.</div>;
  }

  return (
    <section className="officialRegistry" aria-labelledby="official-registry-title">
      <div className="sectionLabel">
        <span className="stepPill">3</span>
        <div>
          <h2 id="official-registry-title">자료의 권위와 쓰임을 구분합니다</h2>
          <p>{registry.interpretation}</p>
        </div>
      </div>
      <div className="sourceLayerRail" aria-label="출처 권위 단계">
        {registry.layers.map((layer) => <LayerSummary key={layer.level} layer={layer} />)}
      </div>
      <div className="officialSourceGroups">
        {registry.layers.map((layer) => (
          <section key={layer.level} aria-labelledby={`source-layer-${layer.level}`}>
            <div className="officialSourceHeading">
              <span>0{layer.level}</span>
              <div><h3 id={`source-layer-${layer.level}`}>{layer.label}</h3><p>{layer.purpose}</p></div>
            </div>
            <SourceList level={layer.level} label={layer.label} sources={sourcesByLayer.get(layer.level) ?? []} />
          </section>
        ))}
      </div>
      <p className="registryVersion">{registry.verified_on ? `검증일 ${registry.verified_on} · ` : ""}출처 {registry.sources.length.toLocaleString("ko-KR")}건</p>
    </section>
  );
}

function SourceList({ level, label, sources }: { level: number; label: string; sources: OfficialSource[] }) {
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const words = query.trim().split(/\s+/).filter(Boolean);
  const matched = words.length ? sources.filter((source) => words.every((word) => source.title.includes(word))) : sources;
  const pageCount = Math.max(1, Math.ceil(matched.length / PAGE_SIZE));
  const visible = matched.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

  if (!sources.length) return <p className="sourceListEmpty">아직 등록한 자료가 없습니다.</p>;
  return (
    <div className="sourceList">
      {sources.length > PAGE_SIZE ? (
        <div className="sourceSearch">
          <label htmlFor={`source-query-${level}`}>학교 이름으로 찾기</label>
          <input id={`source-query-${level}`} type="search" value={query} onChange={(event) => { setQuery(event.target.value); setPage(0); }} placeholder="예: 신목중학교" />
          <span role="status">{matched.length.toLocaleString("ko-KR")}건</span>
        </div>
      ) : null}
      {visible.length ? <ul>{visible.map((source) => <SourceCard key={source.source_id} source={source} />)}</ul> : <p className="sourceListEmpty">찾는 이름의 자료가 없습니다.</p>}
      {pageCount > 1 ? (
        <nav className="pagination" aria-label={`${label} 목록 페이지`}>
          <button type="button" disabled={page === 0} onClick={() => setPage(page - 1)}>← 이전</button>
          <span><strong>{page + 1}</strong> / {pageCount}</span>
          <button type="button" disabled={page + 1 >= pageCount} onClick={() => setPage(page + 1)}>다음 →</button>
        </nav>
      ) : null}
    </div>
  );
}

function SourceCard({ source }: { source: OfficialSource }) {
  const facts = [["발행", source.provider], ["식별자", source.identifier], ["서비스에서의 쓰임", source.service_use]].filter(([, value]) => value);
  return (
    <li>
      <div className="officialSourceTopline">
        <span>{source.curriculum} 개정</span>
        <small>{STATUS_LABELS[source.verification_status] ?? "확인 상태 미기재"}</small>
      </div>
      <h4>{source.title}</h4>
      <dl>{facts.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
      <div className="officialSourceFooter">
        <p>{source.redistribution}</p>
        <a href={source.url} target="_blank" rel="noreferrer">공식 자료 확인 <span aria-hidden="true">↗</span></a>
      </div>
    </li>
  );
}

function LayerSummary({ layer }: { layer: SourceLayer }) {
  return (
    <div>
      <span>{layer.level}</span>
      <strong>{layer.label}</strong>
      <small>{layer.authority}</small>
    </div>
  );
}

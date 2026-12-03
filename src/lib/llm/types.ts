export type LlmProvider = "anthropic" | "openai";
export type LlmFinishReason = "complete" | "length" | "error" | "timeout";

export type LlmUsage = {
  /** 캐시를 쓰지 않은 입력 토큰(Anthropic은 캐시 쓰기 토큰 포함). */
  readonly inputTokens: number;
  /** 캐시에서 읽은 입력 토큰. */
  readonly cachedInputTokens: number;
  readonly outputTokens: number;
  /** Anthropic 캐시 쓰기 토큰(inputTokens에 포함, 단가가 달라 따로 기록). */
  readonly cacheWriteTokens?: number;
};

export type LlmError = {
  /** 예: http_429, http_500, network, stream_interrupted, invalid_event, stream_ended, overloaded_error, refusal */
  readonly code: string;
  /** 비밀값을 제거한 메시지. */
  readonly message: string;
  readonly status?: number;
};

export type StreamCompletionInput = {
  readonly provider: LlmProvider;
  readonly model: string;
  readonly system: string;
  readonly user: string;
  readonly maxOutputTokens: number;
  /** W3 P2: 첫 스트림 이벤트(어떤 이벤트든 — 생각 블록 시작 포함)를 기다리는 시간. 넘으면 first_event_timeout(연결 실패로 분류). 기본 90초, 0이면 끔. */
  readonly firstEventTimeoutMs?: number;
  readonly timeoutMs: number;
  /** 텍스트 조각이 도착할 때마다 호출된다. */
  readonly onText?: (delta: string) => void;
  /** 생략하면 ANTHROPIC_API_KEY / OPENAI_API_KEY 환경변수. */
  readonly apiKey?: string;
  /** 테스트용 주입. 생략하면 전역 fetch. */
  readonly fetchImpl?: typeof fetch;
  /** Anthropic 시스템 프롬프트에 cache_control을 붙인다. 기본 true. */
  readonly cacheSystem?: boolean;
  /**
   * AM2: 시스템 프롬프트를 여러 덩어리로 나눠 덩어리마다 cache_control을 붙인다(Anthropic, 최대 4). system은 이 덩어리를 "\n\n"으로 이은 글과 같아야 한다.
   * 세운·대운 장 묶음 호출: [작가 규칙(모든 책 공통)] + [인물·근거 카드(이 책의 묶음 공통)].
   */
  readonly systemParts?: readonly string[];
  /** 최종판3 4: 응답을 이 JSON 스키마로 묶는다(Anthropic output_config.format). 검수 호출만 쓴다. */
  readonly jsonSchema?: Readonly<Record<string, unknown>>;
  /**
   * AM 7부(덕짱님 결정 2026-11-11): "adaptive-low"면 모델 기본 생각 설정 대신 짧은 생각(thinking adaptive, effort low)으로 부른다(Anthropic만).
   * 작가가 between_tools인데도 생각 블록 하나로 출력 상한을 다 쓰고 본문 0자로 끝났을 때의 1회 재호출에만 쓴다.
   */
  readonly thinking?: "adaptive-low" | LlmThinkingSetting;
  /** 호출하는 쪽이 스트림을 끊을 때(예: 작업 lease를 잃음). 끊기면 finishReason "error", code "aborted". */
  readonly signal?: AbortSignal;
};

/**
 * paid v1(S1 결정 10, 2026-11-30): 호출별 생각 설정. 운영 MODEL_OPTIONS(모델별 기본)는 그대로 두고 이 호출만 바꾼다(Anthropic만).
 * 예: C4 = { type: "adaptive", effort: "high" }. 원문 키(rawKey)에 들어간다(thinkingKey).
 */
export type LlmThinkingSetting = {
  readonly type: "adaptive";
  readonly effort: "low" | "medium" | "high";
  /**
   * P3-7a 답 3(2026-12-03): 생각 표시. 생략하면 모델 기본(Sonnet 5.5는 omitted — 생각 글 0자). "summarized"면 생각 요약 글이 온다(비용 · 생각량은 같고 보이는 것만 바뀜).
   * 개발 시험(7b · 7c) 전용 — 운영 기본값은 P-6 전에 정한다. 원문 키(thinkingKey)에 들어간다.
   */
  readonly display?: "summarized";
};

/**
 * HOTFIX-W1 1부: 호출 한 번의 관측 기록(원고·생각 내용 없이 크기만). book_generation_runs.calls·Book meta에 그대로 남는다.
 * - stop: 공급자가 보낸 끝난 이유 원문(Anthropic stop_reason, OpenAI status/incomplete 이유).
 * - sent: 보낸 max_tokens·thinking·effort(모델 설정 그대로).
 * - blocks: 블록 종류별 수와 글자 수(text·thinking·redacted_thinking 등). 생각 내용은 저장하지 않는다(omitted라 보통 0자).
 * - firstTextMs: 요청부터 첫 본문 글자까지(없으면 null). thinkingTokens: 공급자가 따로 세어 주면(없으면 생략).
 */
export type LlmObserved = {
  readonly stop: string | null;
  readonly sent: { readonly maxTokens: number; readonly thinking: string | null; readonly effort: string | null; readonly display?: string };
  readonly blocks: Readonly<Record<string, { readonly n: number; readonly chars: number }>>;
  readonly firstTextMs: number | null;
  readonly thinkingTokens?: number;
};

export type StreamCompletionResult = {
  /** 실패해도 중간까지 받은 텍스트를 그대로 돌려준다. */
  readonly text: string;
  readonly finishReason: LlmFinishReason;
  readonly usage: LlmUsage;
  /** 가격표에 없는 모델이면 null(토큰만 기록). */
  readonly costUsd: number | null;
  readonly requestId: string | null;
  readonly error?: LlmError;
  /** HOTFIX-W1 1부 관측(드라이버가 채운다. 시험 주입 stream은 없을 수 있다). */
  readonly observed?: LlmObserved;
  /**
   * P3-7b: 생각 블록 글(thinking.display "summarized"일 때만 글이 온다 — omitted면 0자라 이 칸이 없다).
   * 저장은 부르는 쪽이 정한다: 개발 시험 도구(tools/paid/run.ts)만 개발 책 json에 남기고, 운영(발행 · 원장 · Book)은 쓰지 않는다.
   */
  readonly thinkingText?: string;
};

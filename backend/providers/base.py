"""
RailPilot AI - Base Provider Abstraction
Provides common contracts, circuit breaker, rate limit tracking, and response envelope.
"""
from abc import ABC, abstractmethod
from datetime import datetime, timezone
from enum import Enum
from typing import Any, Dict, List, Optional
import time


class ProviderHealth(str, Enum):
    ONLINE = "ONLINE"
    DEGRADED = "DEGRADED"
    OFFLINE = "OFFLINE"
    UNCONFIGURED = "UNCONFIGURED"


class CircuitState(str, Enum):
    CLOSED = "CLOSED"      # Normal operation
    OPEN = "OPEN"          # Failing, fast reject
    HALF_OPEN = "HALF_OPEN"  # Testing recovery


class CircuitBreaker:
    """Standard circuit breaker pattern to protect against cascading external API failures."""
    def __init__(self, failure_threshold: int = 5, recovery_timeout_sec: float = 30.0):
        self.failure_threshold = failure_threshold
        self.recovery_timeout_sec = recovery_timeout_sec
        self.failure_count = 0
        self.state = CircuitState.CLOSED
        self.last_failure_time = 0.0

    def can_execute(self) -> bool:
        if self.state == CircuitState.CLOSED:
            return True
        now = time.time()
        if self.state == CircuitState.OPEN:
            if now - self.last_failure_time >= self.recovery_timeout_sec:
                self.state = CircuitState.HALF_OPEN
                return True
            return False
        # HALF_OPEN: allow single trial
        return True

    def record_success(self):
        self.failure_count = 0
        self.state = CircuitState.CLOSED

    def record_failure(self):
        self.failure_count += 1
        self.last_failure_time = time.time()
        if self.failure_count >= self.failure_threshold:
            self.state = CircuitState.OPEN


class NormalizedEnvelope:
    """Standard response envelope across all provider responses."""
    def __init__(
        self,
        success: bool,
        data: Any,
        provider_name: str,
        latency_ms: float = 0.0,
        cached: bool = False,
        is_mock: bool = False,
        error: Optional[str] = None,
        credits_used: Optional[float] = None,
        source_id: Optional[str] = None,
        attribution: Optional[str] = None,
        rate_limit_reset_sec: Optional[int] = None,
    ):
        self.success = success
        self.data = data
        self.provider_name = provider_name
        self.latency_ms = round(latency_ms, 2)
        self.cached = cached
        self.is_mock = is_mock
        self.error = error
        self.credits_used = credits_used
        self.source_id = source_id
        self.attribution = attribution
        self.rate_limit_reset_sec = rate_limit_reset_sec
        self.timestamp = datetime.now(timezone.utc).isoformat()

    def to_dict(self) -> Dict[str, Any]:
        return {
            "success": self.success,
            "data": self.data,
            "metadata": {
                "provider": self.provider_name,
                "latency_ms": self.latency_ms,
                "cached": self.cached,
                "is_mock": self.is_mock,
                "credits_used": self.credits_used,
                "source_id": self.source_id,
                "attribution": self.attribution,
                "rate_limit_reset_sec": self.rate_limit_reset_sec,
                "timestamp": self.timestamp,
            },
            "error": self.error,
        }


class BaseProvider(ABC):
    """Abstract base class for all providers."""

    def __init__(self, name: str, enabled: bool = True, priority: int = 10):
        self.name = name
        self.enabled = enabled
        self.priority = priority
        self.circuit_breaker = CircuitBreaker()
        self.total_calls = 0
        self.failed_calls = 0
        self.total_latency_ms = 0.0
        self.last_error: Optional[str] = None
        self.last_called_at: Optional[str] = None

    @abstractmethod
    def is_configured(self) -> bool:
        """Return True if credentials or required config is present."""
        pass

    @abstractmethod
    async def health_check(self) -> ProviderHealth:
        """Perform a quick health ping."""
        pass

    def record_metrics(self, latency_ms: float, success: bool, error_msg: Optional[str] = None):
        self.total_calls += 1
        self.total_latency_ms += latency_ms
        self.last_called_at = datetime.now(timezone.utc).isoformat()
        if success:
            self.circuit_breaker.record_success()
        else:
            self.failed_calls += 1
            self.last_error = error_msg
            self.circuit_breaker.record_failure()

    def get_stats(self) -> Dict[str, Any]:
        avg_latency = (
            round(self.total_latency_ms / self.total_calls, 2)
            if self.total_calls > 0
            else 0.0
        )
        return {
            "name": self.name,
            "enabled": self.enabled,
            "priority": self.priority,
            "configured": self.is_configured(),
            "circuit_state": self.circuit_breaker.state.value,
            "total_calls": self.total_calls,
            "failed_calls": self.failed_calls,
            "avg_latency_ms": avg_latency,
            "last_error": self.last_error,
            "last_called_at": self.last_called_at,
        }

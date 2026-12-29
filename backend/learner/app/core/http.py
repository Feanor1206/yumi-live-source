import asyncio
from dataclasses import dataclass
from hmac import compare_digest
from typing import Annotated
from uuid import UUID

import jwt
from fastapi import Depends, Request
from fastapi.security import APIKeyHeader, HTTPAuthorizationCredentials, HTTPBearer
from jwt import PyJWKClient
from opentelemetry import trace
from starlette.responses import JSONResponse

Bearer = HTTPBearer(auto_error=False)
InternalKey = APIKeyHeader(name="X-Internal-Token", auto_error=False)


class Problem(Exception):
    def __init__(self, status: int, code: str, title: str) -> None:
        super().__init__(title)
        self.status = status
        self.code = code
        self.title = title

    def response(self, path: str, errors: list[dict[str, str]] | None = None) -> JSONResponse:
        body: dict[str, object] = {
            "type": f"https://bislama-learn.dev/problems/{self.code.lower().replace('_', '-')}",
            "title": self.title,
            "status": self.status,
            "code": self.code,
            "instance": path,
        }
        context = trace.get_current_span().get_span_context()
        if context.is_valid:
            body["trace_id"] = f"{context.trace_id:032x}"
        if errors:
            body["errors"] = errors
        headers = {"WWW-Authenticate": "Bearer"} if self.status == 401 else None
        return JSONResponse(
            body, status_code=self.status, media_type="application/problem+json", headers=headers
        )


@dataclass(frozen=True, slots=True)
class Learner:
    id: UUID
    timezone: str | None


class JwtVerifier:
    def __init__(self, url: str, issuer: str, audience: str) -> None:
        self.keys = PyJWKClient(url, cache_jwk_set=True, lifespan=3600, timeout=2.0)
        self.issuer = issuer
        self.audience = audience

    def verify(self, token: str) -> Learner:
        header = jwt.get_unverified_header(token)
        if (
            header.get("alg") != "RS256"
            or not isinstance(header.get("kid"), str)
            or not header["kid"]
        ):
            raise jwt.InvalidTokenError("Unexpected token header")
        key = self.keys.get_signing_key_from_jwt(token)
        claims = jwt.decode(
            token,
            key.key,
            algorithms=["RS256"],
            audience=self.audience,
            issuer=self.issuer,
            leeway=30,
            options={"require": ["exp", "sub"]},
        )
        timezone = claims.get("tz")
        return Learner(UUID(claims["sub"]), timezone if isinstance(timezone, str) else None)


async def learner(
    request: Request, credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(Bearer)]
) -> Learner:
    if credentials is not None:
        verifier: JwtVerifier = request.app.state.verifier
        try:
            return await asyncio.to_thread(verifier.verify, credentials.credentials)
        except (jwt.PyJWTError, ValueError):
            pass
    raise Problem(401, "UNAUTHENTICATED", "Authentication required")


def internal(request: Request, supplied: Annotated[str | None, Depends(InternalKey)]) -> None:
    expected: bytes = request.app.state.internal_token
    if supplied is None or not compare_digest(supplied.encode(), expected):
        raise Problem(401, "UNAUTHENTICATED", "Authentication required")

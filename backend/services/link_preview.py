"""Safe public link metadata extraction for optional product pages."""

from __future__ import annotations

import ipaddress
import json
import re
import socket
import urllib.error
import urllib.request
from html.parser import HTMLParser
from urllib.parse import urljoin, urlparse

from fastapi import HTTPException

MAX_PREVIEW_BYTES = 350_000
REQUEST_TIMEOUT_SECONDS = 8
MAX_REDIRECTS = 3
ALLOWED_CONTENT_TYPES = ("text/html", "application/xhtml+xml")


def validate_public_http_url(url: str) -> str:
    """Reject non-http(s), credentialed and private/loopback destinations."""
    cleaned = str(url or "").strip()
    if not cleaned:
        raise HTTPException(status_code=400, detail="Enter a product or store link first.")
    if len(cleaned) > 500:
        raise HTTPException(status_code=400, detail="That link is too long. Use a shorter link.")
    parsed = urlparse(cleaned)
    if parsed.scheme not in ("http", "https"):
        raise HTTPException(
            status_code=400,
            detail="Enter a full link starting with http:// or https://.",
        )
    if parsed.username or parsed.password:
        raise HTTPException(
            status_code=400,
            detail="Links with usernames or passwords are not supported.",
        )
    hostname = parsed.hostname
    if not hostname:
        raise HTTPException(status_code=400, detail="That link is missing a website address.")
    if parsed.port not in (None, 80, 443):
        raise HTTPException(
            status_code=400,
            detail="Only standard web links on port 80 or 443 are supported.",
        )
    try:
        infos = socket.getaddrinfo(hostname, parsed.port or 443, type=socket.SOCK_STREAM)
    except socket.gaierror:
        raise HTTPException(
            status_code=400,
            detail="Could not find that website. Check the link and try again.",
        ) from None
    if not infos:
        raise HTTPException(
            status_code=400,
            detail="Could not find that website. Check the link and try again.",
        )
    for info in infos:
        raw_ip = info[4][0]
        try:
            address = ipaddress.ip_address(str(raw_ip).split("%", 1)[0])
        except ValueError:
            raise HTTPException(
                status_code=400,
                detail="That website address is not allowed.",
            ) from None
        if (
            address.is_private
            or address.is_loopback
            or address.is_link_local
            or address.is_multicast
            or address.is_reserved
            or address.is_unspecified
        ):
            raise HTTPException(
                status_code=400,
                detail="Only public websites can be fetched. Private and local addresses are blocked.",
            )
    return cleaned


class _SafeRedirectHandler(urllib.request.HTTPRedirectHandler):
    max_redirections = MAX_REDIRECTS

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        target = urljoin(req.full_url, newurl)
        validate_public_http_url(target)
        return super().redirect_request(req, fp, code, msg, headers, target)


class _MetadataParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.title_parts: list[str] = []
        self.in_title = False
        self.meta: dict[str, str] = {}
        self.json_ld_parts: list[str] = []
        self.in_json_ld = False
        self.text_parts: list[str] = []

    def handle_starttag(self, tag, attrs):
        attributes = {str(key).lower(): (value or "") for key, value in attrs}
        tag = tag.lower()
        if tag == "title":
            self.in_title = True
        elif tag == "meta":
            key = (
                attributes.get("property")
                or attributes.get("name")
                or attributes.get("itemprop")
            ).strip().lower()
            content = attributes.get("content", "").strip()
            if key and content and key not in self.meta:
                self.meta[key] = content
        elif tag == "script" and "ld+json" in attributes.get("type", "").lower():
            self.in_json_ld = True
        elif tag in ("p", "li", "h1", "h2"):
            self.text_parts.append(" ")

    def handle_endtag(self, tag):
        tag = tag.lower()
        if tag == "title":
            self.in_title = False
        elif tag == "script" and self.in_json_ld:
            self.in_json_ld = False

    def handle_data(self, data):
        if self.in_title:
            self.title_parts.append(data)
        if self.in_json_ld:
            self.json_ld_parts.append(data)
        elif data.strip():
            self.text_parts.append(data.strip())

    @property
    def title(self) -> str:
        return " ".join("".join(self.title_parts).split())

    @property
    def visible_text(self) -> str:
        return re.sub(r"\s+", " ", " ".join(self.text_parts)).strip()


def _clean_text(value: object, limit: int) -> str:
    if not isinstance(value, str):
        return ""
    return re.sub(r"\s+", " ", value).strip()[:limit]


def _first_json_ld_product(text: str) -> dict:
    try:
        parsed = json.loads(text)
    except (TypeError, ValueError):
        return {}
    candidates = parsed if isinstance(parsed, list) else [parsed]
    for candidate in candidates:
        if not isinstance(candidate, dict):
            continue
        graph = candidate.get("@graph")
        if isinstance(graph, list):
            candidates.extend(item for item in graph if isinstance(item, dict))
        kind = str(candidate.get("@type", "")).lower()
        if "product" in kind or "organization" in kind or "localbusiness" in kind:
            return candidate
    return {}


def _extract_preview(html_text: str, final_url: str) -> dict:
    parser = _MetadataParser()
    try:
        parser.feed(html_text[:MAX_PREVIEW_BYTES])
    except Exception:
        pass

    product = _first_json_ld_product("".join(parser.json_ld_parts))
    title = (
        parser.meta.get("og:title")
        or parser.meta.get("twitter:title")
        or _clean_text(product.get("name"), 160)
        or parser.title
        or _clean_text(product.get("headline"), 160)
    )
    description = (
        parser.meta.get("og:description")
        or parser.meta.get("twitter:description")
        or parser.meta.get("description")
        or _clean_text(product.get("description"), 500)
        or parser.visible_text[:500]
    )
    image = parser.meta.get("og:image") or parser.meta.get("twitter:image") or ""
    if not image:
        raw_image = product.get("image")
        if isinstance(raw_image, list) and raw_image:
            raw_image = raw_image[0]
        if isinstance(raw_image, dict):
            raw_image = raw_image.get("url")
        if isinstance(raw_image, str):
            image = raw_image
    site_name = parser.meta.get("og:site_name") or ""
    return {
        "url": final_url,
        "title": _clean_text(title, 160),
        "description": _clean_text(description, 500),
        "site_name": _clean_text(site_name, 120),
        "image_url": urljoin(final_url, image.strip())[:500] if image.strip() else "",
    }


def fetch_link_preview(url: str) -> dict:
    safe_url = validate_public_http_url(url)
    request = urllib.request.Request(
        safe_url,
        headers={
            "User-Agent": "AutoAdLinkPreview/1.0 (+https://autoad.local)",
            "Accept": "text/html,application/xhtml+xml;q=0.9,*/*;q=0.1",
        },
    )
    opener = urllib.request.build_opener(_SafeRedirectHandler())
    try:
        with opener.open(request, timeout=REQUEST_TIMEOUT_SECONDS) as response:
            final_url = response.geturl()
            validate_public_http_url(final_url)
            content_type = (response.headers.get("Content-Type") or "").split(";", 1)[0].strip().lower()
            if content_type and content_type not in ALLOWED_CONTENT_TYPES:
                raise HTTPException(
                    status_code=422,
                    detail="That link is not a web page AutoAd can read. Try a product or home page link.",
                )
            raw = response.read(MAX_PREVIEW_BYTES + 1)[:MAX_PREVIEW_BYTES]
            charset = response.headers.get_content_charset() or "utf-8"
    except HTTPException:
        raise
    except urllib.error.HTTPError as exc:
        raise HTTPException(
            status_code=422,
            detail=f"That website returned an error ({exc.code}). Check that the link is public.",
        ) from None
    except (urllib.error.URLError, TimeoutError, OSError):
        raise HTTPException(
            status_code=502,
            detail="Could not open that link. Check the address or paste the product details manually.",
        ) from None

    try:
        html_text = raw.decode(charset, errors="replace")
    except LookupError:
        html_text = raw.decode("utf-8", errors="replace")
    preview = _extract_preview(html_text, final_url)
    if not preview["title"] and not preview["description"]:
        raise HTTPException(
            status_code=422,
            detail="No product details were found on that page. You can type the details manually.",
        )
    return preview

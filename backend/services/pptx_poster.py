"""Build a layered, editable PowerPoint poster for Canva import."""

from __future__ import annotations

import io
from typing import Any

from PIL import Image as PILImage
from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import MSO_ANCHOR, PP_ALIGN
from pptx.util import Inches, Pt

PALETTES = {
    "cobalt": {
        "accent": "5ed8c8",
        "deep": "0a2f6e",
        "ink": "0a1b33",
        "paper": "f2f7f9",
    },
    "mint": {
        "accent": "0647a5",
        "deep": "0e4c45",
        "ink": "072c28",
        "paper": "f2f7f9",
    },
    "amber": {
        "accent": "f0a23b",
        "deep": "43220d",
        "ink": "2b1608",
        "paper": "fff7ea",
    },
    "rose": {
        "accent": "f29ab0",
        "deep": "5b1b33",
        "ink": "37101f",
        "paper": "fff5f7",
    },
    "forest": {
        "accent": "c5df61",
        "deep": "173d2a",
        "ink": "0c2819",
        "paper": "f4f8ee",
    },
}

SCRIPT_FONTS = {
    "en": "Noto Sans",
    "hi": "Noto Sans Devanagari",
    "mai": "Noto Sans Devanagari",
    "mr": "Noto Sans Devanagari",
    "bn": "Noto Sans Bengali",
    "gu": "Noto Sans Gujarati",
    "kn": "Noto Sans Kannada",
    "ml": "Noto Sans Malayalam",
    "od": "Noto Sans Oriya",
    "pa": "Noto Sans Gurmukhi",
    "ta": "Noto Sans Tamil",
    "te": "Noto Sans Telugu",
}

SLIDE_INCHES = 10.0


def _rgb(hex_color: str) -> RGBColor:
    value = str(hex_color or "").strip().lstrip("#")
    try:
        return RGBColor.from_string(value.upper())
    except ValueError:
        return RGBColor.from_string("0A1B33")


def _palette(name: str) -> dict[str, RGBColor]:
    raw = PALETTES.get(str(name or ""), PALETTES["cobalt"])
    return {key: _rgb(value) for key, value in raw.items()}


def _font_name(language: str) -> str:
    return SCRIPT_FONTS.get(str(language or "en"), SCRIPT_FONTS["en"])


def _clean(value: Any, limit: int) -> str:
    return " ".join(str(value or "").split()).strip()[:limit]


def _set_bg(slide, color: RGBColor) -> None:
    fill = slide.background.fill
    fill.solid()
    fill.fore_color.rgb = color


def _rect(
    slide,
    x: float,
    y: float,
    width: float,
    height: float,
    color: RGBColor,
    *,
    rounded: bool = False,
) -> None:
    shape_type = MSO_SHAPE.ROUNDED_RECTANGLE if rounded else MSO_SHAPE.RECTANGLE
    shape = slide.shapes.add_shape(
        shape_type, Inches(x), Inches(y), Inches(width), Inches(height)
    )
    shape.fill.solid()
    shape.fill.fore_color.rgb = color
    shape.line.fill.background()
    if rounded:
        try:
            shape.adjustments[0] = 0.08
        except (IndexError, ValueError):
            pass


def _add_text(
    slide,
    text: str,
    *,
    x: float,
    y: float,
    width: float,
    height: float,
    font_size: float,
    color: RGBColor,
    font_name: str,
    bold: bool = False,
    align=PP_ALIGN.LEFT,
    anchor=MSO_ANCHOR.TOP,
    spacing: float = 1.05,
) -> None:
    clean = _clean(text, 800)
    if not clean:
        return
    box = slide.shapes.add_textbox(
        Inches(x), Inches(y), Inches(width), Inches(height)
    )
    frame = box.text_frame
    frame.clear()
    frame.word_wrap = True
    frame.vertical_anchor = anchor
    frame.margin_left = 0
    frame.margin_right = 0
    frame.margin_top = 0
    frame.margin_bottom = 0
    paragraph = frame.paragraphs[0]
    paragraph.alignment = align
    paragraph.line_spacing = spacing
    run = paragraph.add_run()
    run.text = clean
    run.font.name = font_name
    run.font.size = Pt(font_size)
    run.font.bold = bold
    run.font.color.rgb = color


def _add_cover_picture(
    slide,
    photo_bytes: bytes,
    *,
    x: float,
    y: float,
    width: float,
    height: float,
    alt_text: str = "Product photo",
):
    stream = io.BytesIO(photo_bytes)
    try:
        with PILImage.open(io.BytesIO(photo_bytes)) as image:
            image_width, image_height = image.size
    except Exception:
        image_width, image_height = 1, 1
    if image_width <= 0 or image_height <= 0:
        image_width, image_height = 1, 1
    image_ratio = image_width / image_height
    box_ratio = width / height
    picture = slide.shapes.add_picture(
        stream,
        Inches(x),
        Inches(y),
        width=Inches(width),
        height=Inches(height),
    )
    if image_ratio > box_ratio:
        visible = box_ratio / image_ratio
        crop = max(0.0, (1.0 - visible) / 2.0)
        picture.crop_left = crop
        picture.crop_right = crop
    elif image_ratio < box_ratio:
        visible = image_ratio / box_ratio
        crop = max(0.0, (1.0 - visible) / 2.0)
        picture.crop_top = crop
        picture.crop_bottom = crop
    try:
        picture._element.nvPicPr.cNvPr.set("descr", alt_text)
    except Exception:
        pass
    return picture


def build_layered_poster_pptx(
    spec: dict[str, Any], photo_bytes: bytes
) -> bytes:
    """Return a square PPTX with separate photo and editable text layers."""
    palette = _palette(spec.get("palette"))
    layout = str(spec.get("layout") or "poster")
    if layout not in ("poster", "frame", "split"):
        layout = "poster"
    font = _font_name(spec.get("language") or "en")
    business = _clean(spec.get("business_name"), 80)
    occasion = _clean(spec.get("occasion"), 120)
    headline = _clean(spec.get("headline"), 160)
    subheadline = _clean(spec.get("subheadline"), 240)
    cta = _clean(spec.get("cta"), 120)
    if not headline:
        headline = occasion or business or "AutoAd"
    kicker = occasion if occasion and occasion.lower() != headline.lower() else business

    presentation = Presentation()
    presentation.slide_width = Inches(SLIDE_INCHES)
    presentation.slide_height = Inches(SLIDE_INCHES)
    blank_layout = presentation.slide_layouts[6]
    slide = presentation.slides.add_slide(blank_layout)

    if layout == "frame":
        _set_bg(slide, palette["paper"])
        _rect(slide, 0.0, 0.0, 0.18, SLIDE_INCHES, palette["deep"])
        _add_cover_picture(
            slide,
            photo_bytes,
            x=0.55,
            y=0.55,
            width=8.9,
            height=5.95,
            alt_text=business or "Product photo",
        )
        _rect(slide, 0.55, 6.78, 1.1, 0.08, palette["accent"])
        if kicker:
            _add_text(
                slide,
                kicker,
                x=0.6,
                y=7.0,
                width=8.8,
                height=0.36,
                font_size=15,
                color=palette["deep"],
                font_name=font,
                bold=True,
            )
        _add_text(
            slide,
            headline,
            x=0.6,
            y=7.36,
            width=8.8,
            height=1.1,
            font_size=33,
            color=palette["deep"],
            font_name=font,
            bold=True,
        )
        if subheadline:
            _add_text(
                slide,
                subheadline,
                x=0.6,
                y=8.48,
                width=8.8,
                height=0.72,
                font_size=16,
                color=palette["ink"],
                font_name=font,
            )
        if cta:
            _rect(slide, 0.6, 9.2, 3.9, 0.5, palette["deep"], rounded=True)
            _add_text(
                slide,
                cta,
                x=0.82,
                y=9.3,
                width=3.5,
                height=0.32,
                font_size=13,
                color=palette["paper"],
                font_name=font,
                bold=True,
            )
    elif layout == "split":
        _set_bg(slide, palette["paper"])
        _rect(slide, 0.0, 0.0, 4.35, SLIDE_INCHES, palette["deep"])
        _add_cover_picture(
            slide,
            photo_bytes,
            x=4.35,
            y=0.0,
            width=5.65,
            height=SLIDE_INCHES,
            alt_text=business or "Product photo",
        )
        _rect(slide, 0.55, 0.65, 0.9, 0.08, palette["accent"])
        if kicker:
            _add_text(
                slide,
                kicker,
                x=0.55,
                y=0.9,
                width=3.35,
                height=0.95,
                font_size=15,
                color=palette["accent"],
                font_name=font,
                bold=True,
            )
        _add_text(
            slide,
            headline,
            x=0.55,
            y=2.05,
            width=3.35,
            height=2.65,
            font_size=34,
            color=palette["paper"],
            font_name=font,
            bold=True,
        )
        if subheadline:
            _add_text(
                slide,
                subheadline,
                x=0.55,
                y=5.0,
                width=3.35,
                height=2.15,
                font_size=16,
                color=palette["paper"],
                font_name=font,
            )
        if cta:
            _rect(slide, 0.55, 8.45, 3.1, 0.62, palette["accent"], rounded=True)
            _add_text(
                slide,
                cta,
                x=0.75,
                y=8.59,
                width=2.75,
                height=0.34,
                font_size=13,
                color=palette["ink"],
                font_name=font,
                bold=True,
            )
    else:
        _set_bg(slide, palette["ink"])
        _add_cover_picture(
            slide,
            photo_bytes,
            x=0.0,
            y=0.0,
            width=SLIDE_INCHES,
            height=SLIDE_INCHES,
            alt_text=business or "Product photo",
        )
        if kicker:
            _rect(slide, 0.55, 0.58, 4.5, 0.62, palette["deep"], rounded=True)
            _add_text(
                slide,
                kicker,
                x=0.78,
                y=0.72,
                width=4.05,
                height=0.34,
                font_size=14,
                color=palette["paper"],
                font_name=font,
                bold=True,
            )
        _rect(slide, 0.0, 6.15, SLIDE_INCHES, 3.85, palette["deep"])
        _rect(slide, 0.6, 6.45, 0.9, 0.08, palette["accent"])
        _add_text(
            slide,
            headline,
            x=0.6,
            y=6.7,
            width=8.8,
            height=1.35,
            font_size=35,
            color=palette["paper"],
            font_name=font,
            bold=True,
        )
        if subheadline:
            _add_text(
                slide,
                subheadline,
                x=0.6,
                y=8.12,
                width=7.9,
                height=0.72,
                font_size=16,
                color=palette["paper"],
                font_name=font,
            )
        if cta:
            _rect(slide, 0.6, 9.05, 3.9, 0.52, palette["accent"], rounded=True)
            _add_text(
                slide,
                cta,
                x=0.82,
                y=9.16,
                width=3.5,
                height=0.32,
                font_size=13,
                color=palette["ink"],
                font_name=font,
                bold=True,
            )

    output = io.BytesIO()
    presentation.save(output)
    return output.getvalue()

---
name: "brand-guidelines"
description: "Applies LokaTech official brand colors and typography. Invoke when creating documents, presentations, or designs that require LokaTech brand consistency."
---

# Brand Guidelines Skill

This skill provides access to LokaTech's official brand guidelines, including colors, typography, and design principles.

## Core Brand Elements

### Brand Colors

| Color Name | Hex Code | RGB | Usage |
|------------|----------|-----|-------|
| Primary Black | `#141413` | 20, 20, 19 | Body text, headings, primary elements |
| Primary White | `#faf9f5` | 250, 249, 245 | Backgrounds, light elements |
| Accent Purple | `#6b46c1` | 107, 70, 193 | Interactive elements, highlights |
| Accent Blue | `#3182ce` | 49, 130, 206 | Secondary interactive elements |
| Accent Green | `#38a169` | 56, 161, 105 | Success states, positive indicators |
| Accent Yellow | `#d69e2e` | 214, 158, 46 | Warnings, attention indicators |
| Accent Red | `#e53e3e` | 229, 62, 62 | Error states, negative indicators |

### Typography

#### Fonts
- **Primary Font**: Poppins (sans-serif)
  - Usage: Headings, titles, UI elements
  - Characteristics: Modern, clean, readable

- **Secondary Font**: Lora (serif)
  - Usage: Body text, long-form content
  - Characteristics: Elegant, traditional, readable for long passages

#### Font Sizes
- **H1**: 32px - 48px
- **H2**: 24px - 36px
- **H3**: 20px - 28px
- **Body**: 16px - 18px
- **Caption**: 14px - 16px

### Design Principles

1. **Clarity**: Prioritize readability and understanding
2. **Simplicity**: Keep designs clean and uncluttered
3. **Consistency**: Apply brand elements uniformly
4. **Accessibility**: Ensure designs are inclusive for all users
5. **Modernity**: Embrace contemporary design trends

## Usage Guidelines

### Documents
- Use Lora for body text, Poppins for headings
- Apply primary black for text, primary white for background
- Use accent colors sparingly for emphasis

### Presentations
- Start with brand colors as the foundation
- Use Poppins for slide titles and headings
- Keep slides uncluttered with ample white space
- Use accent colors for key points and visual hierarchy

### Web Design
- Use responsive typography
- Ensure sufficient color contrast
- Apply brand colors consistently across UI elements
- Optimize for accessibility

### Social Media
- Use brand colors in graphics and visuals
- Maintain consistent typography
- Include brand elements appropriately

## Configuration

Create a `brand_config.json` file in the project root to customize brand settings:

```json
{
  "primary_colors": {
    "black": "#141413",
    "white": "#faf9f5"
  },
  "accent_colors": {
    "purple": "#6b46c1",
    "blue": "#3182ce",
    "green": "#38a169",
    "yellow": "#d69e2e",
    "red": "#e53e3e"
  },
  "typography": {
    "primary_font": "Poppins",
    "secondary_font": "Lora",
    "font_sizes": {
      "h1": "32px",
      "h2": "24px",
      "body": "16px"
    }
  }
}
```

## Example Usage

```python
# Example: Applying brand colors to a design
from brand_guidelines import get_brand_colors

colors = get_brand_colors()
# Use colors.primary_black for text
# Use colors.accent_purple for interactive elements
```

## Best Practices

1. **Use colors intentionally**: Don't overuse accent colors
2. **Maintain contrast**: Ensure text is readable against backgrounds
3. **Follow typography hierarchy**: Use appropriate font sizes for different content types
4. **Test accessibility**: Ensure designs meet WCAG standards
5. **Stay consistent**: Apply brand elements uniformly across all materials

## Files

- `brand_config.json`: Brand configuration file
- `brand_colors.py`: Brand color definitions
- `brand_typography.py`: Typography settings
- `brand_utils.py`: Utility functions for applying brand guidelines

## Dependencies

- None required for basic usage
- For advanced design integration, may require: `pillow` (for image processing), `matplotlib` (for data visualization)

## Installation

```bash
# Basic installation (no dependencies)
pip install anthropic-brand-guidelines

# Full installation (with all dependencies)
pip install anthropic-brand-guidelines[full]
```

## License

This skill is provided under the MIT License. See LICENSE for details.

## Version

1.0.0
#!/usr/bin/env python3
"""
Skill Creator Demo
This script demonstrates how to use the skill-creator skill to create new skills.
"""

import os
import sys
import json

def display_skill_creator_info():
    """Display skill-creator information"""
    skill_path = os.path.join(".trae", "skills", "skill-creator")
    skill_file = os.path.join(skill_path, "SKILL.md")
    
    if os.path.exists(skill_file):
        print("✅ Found skill-creator skill!")
        print(f"Skill Location: {skill_file}")
        print()
        
        # Display basic skill info
        print("=== Skill Creator Overview ===")
        print("📋 Purpose: Creates new skills for the workspace")
        print("🔧 Usage: Invoke when user wants to create custom skills")
        print("📝 Format: Generates proper SKILL.md files with frontmatter")
        print()
        return True
    else:
        print("❌ skill-creator skill not found!")
        return False

def create_new_skill(skill_name, description, title, content):
    """Create a new skill using the skill-creator guidelines"""
    print(f"🚀 Creating new skill: {skill_name}")
    print()
    
    # Step 1: Create directory
    skill_dir = os.path.join(".trae", "skills", skill_name)
    if not os.path.exists(skill_dir):
        os.makedirs(skill_dir, exist_ok=True)
        print(f"✅ Created skill directory: {skill_dir}")
    else:
        print(f"⚠️  Skill directory already exists: {skill_dir}")
    print()
    
    # Step 2: Create SKILL.md file
    skill_file = os.path.join(skill_dir, "SKILL.md")
    
    # Generate the SKILL.md content
    skill_content = f"""---
name: "{skill_name}"
description: "{description}"
---

# {title}

{content}
"""
    
    with open(skill_file, "w", encoding="utf-8") as f:
        f.write(skill_content)
    
    print(f"✅ Created skill file: {skill_file}")
    print()
    
    # Step 3: Display the created skill
    print("=== Created Skill Content ===")
    print(skill_content)
    print("============================")
    print()
    
    return skill_file

def validate_skill(skill_file):
    """Validate the created skill"""
    print("🔍 Validating created skill...")
    
    if not os.path.exists(skill_file):
        print(f"❌ Skill file not found: {skill_file}")
        return False
    
    # Check if it has proper frontmatter
    with open(skill_file, "r", encoding="utf-8") as f:
        content = f.read()
    
    if "---\nname:" in content and "description:" in content and "---\n\n#" in content:
        print("✅ Skill validation passed!")
        print("   - Has proper frontmatter")
        print("   - Contains name field")
        print("   - Contains description field")
        print("   - Has proper title format")
        print()
        return True
    else:
        print("❌ Skill validation failed!")
        print("   - Missing required frontmatter fields")
        print()
        return False

def main():
    """Main function to run the skill-creator demo"""
    print("=== Skill Creator Demo ===")
    print("Project Directory:", os.path.abspath("."))
    print()
    
    # Check if skill-creator exists
    if not display_skill_creator_info():
        return 1
    
    # Example: Create a simple calculator skill
    print("📝 Example: Creating a calculator skill")
    print()
    
    skill_name = "calculator"
    description = "Performs basic arithmetic operations. Invoke when user needs to calculate sums, differences, products, or quotients."
    title = "Calculator Skill"
    content = """This skill provides basic arithmetic functionality.

## Features
- Addition (+)
- Subtraction (-)
- Multiplication (*)
- Division (/)

## Usage
Invoke this skill with mathematical expressions to get results."""
    
    # Create the skill
    skill_file = create_new_skill(skill_name, description, title, content)
    
    # Validate the skill
    validate_skill(skill_file)
    
    print("✅ Skill Creator demonstration completed!")
    print()
    print("📚 To learn more about skill creation, check:")
    print(".trae/skills/skill-creator/SKILL.md")
    print()
    print("🔍 New skill created at:")
    print(skill_file)
    
    return 0

if __name__ == "__main__":
    sys.exit(main())
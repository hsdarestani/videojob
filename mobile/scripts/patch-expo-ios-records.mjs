import { readFileSync, writeFileSync } from "node:fs";

// Expo Modules Core 3.0.30 mutates a reference-backed Field's options every
// time it serializes a Record. Video events can reuse those fields across
// threads. Initialize missing keys under a lock and leave assigned keys alone.
const source = new URL(
  "../node_modules/expo-modules-core/ios/Core/Records/Record.swift",
  import.meta.url,
);
const oldFields = `internal func fieldsOf(_ record: Record) -> [AnyFieldInternal] {
  let mirror = Mirror(reflecting: record)
  return allMirrorChildren(mirror).compactMap { (label: String?, value: Any) in
    guard var field = value as? AnyFieldInternal, let key = field.key ?? convertLabelToKey(label) else {
      return nil
    }
    field.options.insert(.keyed(key))
    return field
  }
}`;
const newFields = `private let recordFieldKeyLock = NSLock()

internal func fieldsOf(_ record: Record) -> [AnyFieldInternal] {
  let children = allMirrorChildren(Mirror(reflecting: record))
  recordFieldKeyLock.lock()
  defer { recordFieldKeyLock.unlock() }
  return children.compactMap { (label: String?, value: Any) in
    guard var field = value as? AnyFieldInternal else {
      return nil
    }
    if field.key == nil {
      guard let key = convertLabelToKey(label) else {
        return nil
      }
      field.options.insert(.keyed(key))
    }
    return field
  }
}`;
const current = readFileSync(source, "utf8");
if (!current.includes(newFields)) {
  if (!current.includes(oldFields)) {
    throw new Error("Review the VideoJob iOS Record patch against this Expo Modules Core version.");
  }
  writeFileSync(source, "import Foundation\n\n" + current.replace(oldFields, newFields));
}

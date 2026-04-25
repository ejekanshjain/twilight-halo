export function getFeatureLabel(featureKey: string): string {
  return featureKey
    .split('_')
    .slice(1)
    .map(word =>
      word.length <= 2
        ? word.toUpperCase()
        : `${word.charAt(0).toUpperCase()}${word.slice(1)}`
    )
    .join(' ')
}
